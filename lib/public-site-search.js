'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { areas, courses } = require('../formacion');
const norms = require('../normas');
const schema = 'lne_operational_20261111';
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const stopWords = new Set('a al con de del e el en la las lo los o para por un una y'.split(' '));
const courseById = new Map(courses.map(course => [course.id, course]));
const lawPattern = /\b(?:ley(?:\s+org[aá]nica)?|decreto\s+legislativo|d\.?\s*leg\.?|decreto\s+supremo|d\.?\s*s\.?)\s+(?:n(?:ro|[.°ºo])*\.?\s*)?(\d+(?:-\d+)?)(?![\w-])/i;
const arabic = /\d{1,5}(?:\.\d+)*(?:-[a-z0-9]+)?/i.source;
const articlePattern = new RegExp('\\bart(?:[ií]culos?)?\\.?\\s+(?:n[.°ºo]+\\s*)?(' + arabic + '|[ivxlcdm]{1,8})(?![\\w-])', 'i');
const barePattern = new RegExp('^(' + arabic + ')$', 'i');
const startPattern = new RegExp('^(' + arabic + ')(?:\\s+|\\s*[,;:]\\s*)(?=\\p{L})', 'iu');
const endPattern = new RegExp('\\s+(' + arabic + ')$', 'i');
const normWords = value => normalize(value).split(' ').filter(word => word && !stopWords.has(word));
const aliasKey = value => normWords(value).sort().join(' ');
const staticNorms = norms.map(norm => {
    const names = [norm.slug, norm.title, norm.menuLabel, norm.displayTitle, ...(norm.aliases || [])].filter(Boolean);
    return { slug: norm.slug, keys: new Set(names.map(aliasKey)), label: normalize([...names, norm.category].join(' ')) };
});
function matchingNorms(phrase) {
    const key = aliasKey(phrase);
    return key ? staticNorms.filter(norm => norm.keys.has(key)).map(norm => norm.slug) : [];
}

function parseSearch(value) {
    const raw = value.trim();
    const law = lawPattern.exec(raw);
    let rest = (law ? raw.slice(0, law.index) + ' ' + raw.slice(law.index + law[0].length) : raw).trim();
    const trailing = !law && endPattern.exec(rest);
    const prefix = trailing ? rest.slice(0, trailing.index) : '';
    const namedPrefix = prefix && (matchingNorms(prefix).length
        || /^(?:c[oó]digo|ley|constituci[oó]n|decreto|reglamento)\b/i.test(prefix));
    const explicit = articlePattern.exec(rest);
    const numbered = explicit && (/^\d/.test(explicit[1]) || /^(?=[ivxlcdm]+$)m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/i.test(explicit[1]));
    const article = (numbered ? explicit : null) || barePattern.exec(rest) || (!law && startPattern.exec(rest))
        || (trailing && (namedPrefix || parseInt(trailing[1], 10) < 1900) ? trailing : null);
    if (article) rest = rest.slice(0, article.index) + ' ' + rest.slice(article.index + article[0].length);
    const tokens = normalize(rest).split(' ').filter(Boolean);
    const significant = tokens.filter(word => !stopWords.has(word));
    const words = [...new Set(significant.length || article || law ? significant : tokens)].slice(0, 8);
    return { number: article?.[1]?.toUpperCase() || null, law: law?.[1] || null, phrase: normalize(rest), words };
}

const localEntries = [
    ...areas.map(area => ({ g:'formation', k:'area', t:area.name, r:area.route })),
    ...courses.map(course => ({ g:'formation', k:'course', t:course.name, r:course.route }))
];
for (const course of courses.filter(course => course.contentFile)) {
    const topics = JSON.parse(fs.readFileSync(path.join(__dirname, '..', course.contentFile.replace(/^\//,'')), 'utf8'));
    for (const topic of topics) {
        localEntries.push({ g:'materials', k:'material', t:topic.titulo, p:course.name, r:course.route+'?class='+encodeURIComponent(topic.id) });
    }
}

function containsWords(label, words) {
    return words.every(word => label.includes(word));
}

function localResults(search) {
    if (search.number || search.law || !search.words.length) return [];
    return localEntries.flatMap(entry => {
        const title = normalize(entry.t);
        if (!containsWords(title + ' ' + normalize(entry.p), search.words)) return [];
        const rank = title === search.phrase ? 0 : title.startsWith(search.phrase) ? 10
            : title.includes(search.phrase) ? 16 : containsWords(title, search.words) ? 22 : 32;
        return [{ ...entry, rank }];
    });
}

const fold = value => "translate(lower(coalesce(" + value + ",'')), 'áéíóúüñ', 'aeiouun')";
const matches = value => fold(value) + ' LIKE ALL($1::text[])';
const concat = (...fields) => "concat_ws(' '," + fields.join(',') + ')';
const summaryTitle = "coalesce(nullif(p.title,''),p.template_name)";
const newsTitle = "(p.document->>'title')";
const normLabel = concat('n.nombre', "replace(n.slug,'-',' ')");
const articleLabel = concat('a.titulo', normLabel);
const summaryLabel = concat(summaryTitle, "replace(p.course_id,'-',' ')");
const newsLabel = concat(newsTitle, "p.document->>'category'");
const publishedArticle = "a.estado='publicado' AND a.contenido_lne->>'esDeclaracion' IS DISTINCT FROM 'true'"
    + " AND a.estructura->>'numero_sintetico' IS DISTINCT FROM 'true'";
const namedLaw = parameter => "(n.slug ~ " + parameter + " OR n.nombre ~ " + parameter + ")";
const normName = value => "trim(regexp_replace(regexp_replace(regexp_replace(" + fold(value)
    + ", '[^a-z0-9]+', ' ', 'g'), '\\m(" + [...stopWords].join('|') + ")\\M', ' ', 'g'), '[[:space:]]+', ' ', 'g'))";

function rankTitle(title, metadata) {
    return 'CASE WHEN ' + fold(title) + ' = $2 THEN 0 WHEN ' + fold(title) + " LIKE $2 || '%' THEN 10"
        + ' WHEN ' + fold(title) + " LIKE '%' || $2 || '%' THEN 16 WHEN " + matches(title) + ' THEN 22'
        + ' WHEN ' + matches(metadata) + ' THEN 32 ELSE 60 END';
}

function topicQuery(full) {
    const search = (metadata, body) => full ? matches(concat(metadata, body)) : matches(metadata);
    return [
        "(SELECT 'norma' AS kind,n.nombre AS title,n.slug,NULL::text AS number,NULL::text AS parent,",
        " CASE WHEN " + rankTitle('n.nombre', normLabel) + " >=32 AND n.slug=ANY($3::text[]) THEN 24 ELSE " + rankTitle('n.nombre', normLabel) + " END AS rank",
        " FROM " + schema + ".normas_legales n WHERE n.estado='publicado' AND (n.slug=ANY($3::text[]) OR " + search(normLabel, 'n.introduccion') + ")",
        " AND EXISTS (SELECT 1 FROM " + schema + ".articulos_legales a WHERE a.codigo=n.codigo AND a.estado='publicado')",
        " ORDER BY rank,n.nombre LIMIT 6)",
        " UNION ALL (SELECT 'article',a.titulo,n.slug,a.numero_articulo,n.nombre," + rankTitle('a.titulo', articleLabel) + "+2 AS rank",
        " FROM " + schema + ".articulos_legales a JOIN " + schema + ".normas_legales n ON n.codigo=a.codigo",
        " WHERE " + publishedArticle + " AND n.estado='publicado' AND " + search(articleLabel, 'a.contenido'),
        " ORDER BY rank,a.orden,a.id LIMIT 6)",
        " UNION ALL (SELECT 'summary'," + summaryTitle + ",p.id::text,NULL,p.course_id," + rankTitle(summaryTitle, summaryLabel) + " AS rank",
        " FROM " + schema + ".summary_publications p WHERE " + search(summaryLabel, 'p.preview_html'),
        " ORDER BY rank,p.published_at DESC,p.id DESC LIMIT 6)",
        " UNION ALL (SELECT 'news'," + newsTitle + ",p.slug,NULL,p.document->>'category'," + rankTitle(newsTitle, newsLabel) + " AS rank",
        " FROM " + schema + ".news_publications p WHERE " + search(newsLabel, concat("p.document->>'summary'", "p.document->>'introduction'", "p.document->>'content'")),
        " ORDER BY rank,p.published_at DESC,p.slug LIMIT 6)"
    ].join('\n');
}

const metadataQuery = topicQuery(false);
const fullTextQuery = topicQuery(true);
const numberedRows = number => "(a.numero_articulo=" + number + " OR a.estructura->>'numero_original'=" + number + " OR a.numero_articulo ~ $3)";
const exactReferences = [
    "SELECT 'article' AS kind,a.titulo AS title,n.slug,a.numero_articulo AS number,n.nombre AS parent,",
    " CASE WHEN a.numero_articulo=$1 THEN 0 ELSE 1 END AS rank",
    " FROM " + schema + ".articulos_legales a JOIN " + schema + ".normas_legales n ON n.codigo=a.codigo",
    " WHERE " + publishedArticle + " AND n.estado='publicado' AND ($2::text IS NULL OR " + namedLaw('$2') + ") AND " + numberedRows('$1'),
    " ORDER BY rank,a.orden,n.nombre,a.id LIMIT 6"
].join('\n');
const themedArticles = [
    "WITH exact_norms AS MATERIALIZED (SELECT n.codigo FROM " + schema + ".normas_legales n WHERE n.estado='publicado'",
    " AND (n.slug=ANY($6::text[]) OR " + normName('n.nombre') + "=$7 OR " + normName('n.slug') + "=$7)),",
    " candidates AS MATERIALIZED (SELECT a.id,a.orden,a.titulo,a.numero_articulo,a.contenido,n.slug,n.nombre,",
    " CASE WHEN exact.codigo IS NOT NULL THEN 0 WHEN n.slug=ANY($4::text[]) OR " + matches(normLabel) + " THEN 4",
    " WHEN " + matches('a.titulo') + " THEN 8 WHEN " + matches(articleLabel) + " THEN 14 ELSE 25 END AS rank",
    " FROM " + schema + ".articulos_legales a JOIN " + schema + ".normas_legales n ON n.codigo=a.codigo",
    " LEFT JOIN exact_norms exact ON exact.codigo=n.codigo",
    " WHERE " + publishedArticle + " AND n.estado='publicado' AND ($5::text IS NULL OR " + namedLaw('$5') + ") AND " + numberedRows('$2'),
    " AND (exact.codigo IS NOT NULL OR (cardinality($6::text[])=0 AND NOT EXISTS (SELECT 1 FROM exact_norms))))",
    " SELECT 'article' AS kind,c.titulo AS title,c.slug,c.numero_articulo AS number,c.nombre AS parent,c.rank",
    " FROM candidates c WHERE c.rank <25 OR " + matches(concat('c.nombre','c.titulo','c.contenido')),
    " ORDER BY rank,(c.numero_articulo=$2) DESC,c.orden,c.nombre,c.id LIMIT 6"
].join('\n');
const namedLawQuery = [
    "SELECT 'norma' AS kind,n.nombre AS title,n.slug,0 AS rank",
    " FROM " + schema + ".normas_legales n WHERE n.estado='publicado' AND " + namedLaw('$2'),
    " AND (cardinality($1::text[])=0 OR n.slug=ANY($3::text[]) OR " + matches(normLabel) + ")",
    " AND EXISTS (SELECT 1 FROM " + schema + ".articulos_legales a WHERE a.codigo=n.codigo AND a.estado='publicado')",
    " ORDER BY n.nombre LIMIT 6"
].join('\n');

function entryFor(row) {
    const slug = encodeURIComponent(row.slug);
    const { rank } = row;
    if (row.kind === 'norma') return {g:'legislation',k:row.kind,t:row.title,r:'/legislacion/'+slug,rank};
    if (row.kind === 'article') return {g:'legislation',k:row.kind,t:row.title,n:row.number,d:row.parent,r:'/legislacion/'+slug+'/articulo/'+encodeURIComponent(row.number),rank};
    if (row.kind === 'news') return {g:'news',k:row.kind,t:row.title,p:row.parent,r:'/noticias/'+slug,rank};
    const course = courseById.get(row.parent);
    return course && {g:'materials',k:row.kind,t:row.title,p:course.name,r:course.route+'/resumen/'+slug,rank};
}

function selectResults(entries, precise) {
    const limits = new Map();
    const paths = new Set();
    const result = [];
    for (const entry of entries.sort((a, b) => a.rank - b.rank)) {
        const section = entry.g === 'materials' ? 'formation' : entry.g;
        const count = limits.get(section) || 0;
        if (paths.has(entry.r) || count >= (precise ? 6 : 3)) continue;
        paths.add(entry.r);
        limits.set(section, count + 1);
        result.push(entry);
        if (result.length === 6) break;
    }
    return result;
}

async function searchPublications(pool, query, full) {
    const patterns = query.words.map(word => '%' + word + '%');
    const slugs = query.words.length ? staticNorms.filter(norm => containsWords(norm.label, query.words)).map(norm => norm.slug) : [];
    const law = query.law ? '(^|[^0-9])' + query.law + '([^0-9]|$)' : null;
    const number = query.number;
    let sql = full ? fullTextQuery : metadataQuery;
    let values = [patterns, query.phrase, slugs];
    if (number) {
        // Grouped article numbers share one public URL. Match whole identifiers.
        const escaped = number.replace(/\./g, '\\.');
        const grouped = '(^|[,;][[:space:]]*|[[:space:]]+[yY][[:space:]]+)' + escaped
            + '([[:space:]]*[,;]|[[:space:]]+[yY][[:space:]]+|$)';
        [sql, values] = query.words.length
            ? [themedArticles, [patterns, number, grouped, slugs, law, matchingNorms(query.phrase), normWords(query.phrase).join(' ')]]
            : [exactReferences, [number, law, grouped]];
    } else if (query.law) {
        [sql, values] = [namedLawQuery, [patterns, law, slugs]];
    }
    const { rows } = await pool.query({ text: sql, values, query_timeout: full ? 5000 : 2400 });
    return rows.map(entryFor).filter(Boolean);
}

function createPublicSearch(pool) {
    const router = require('express').Router();
    router.get('/', async (req, res) => {
        res.set('Cache-Control', 'no-store');
        if (typeof req.query.q !== 'string' || req.query.q.length > 100) return res.status(400).json({ error:'Escribe una búsqueda de hasta 100 caracteres.' });
        const started = performance.now();
        const query = parseSearch(req.query.q);
        const precise = Boolean(query.number || query.law);
        if (!precise && query.phrase.length < 3) return res.json({ entries: [], full: false });
        const local = localResults(query);
        let entries = [];
        let full = !precise && req.query.scope === 'full';
        let partial = !pool;
        if (pool) try {
            entries = await searchPublications(pool, query, full);
            if (!entries.length && !local.length && !precise && !full) {
                full = true;
                entries = await searchPublications(pool, query, true);
            }
        } catch (error) {
            partial = true;
            console.warn('[public-search] Solo coincidencias del catálogo local.', error.code || 'query_failed');
        }
        res.set('Server-Timing', 'site-search;dur=' + Math.round(performance.now() - started));
        return res.json({ entries: selectResults([...entries, ...local], precise), full: full || precise, partial });
    });
    return router;
}

module.exports = createPublicSearch;
module.exports.parseSearch = parseSearch;
module.exports.selectResults = selectResults;
module.exports.searchPublications = searchPublications;
