'use strict';

// Public read model only: uses the publishable key and the existing RLS policies.
// No service credential, writes, draft documents or administration dependencies.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { gzip } = require('node:zlib');
const { promisify } = require('node:util');
const compress = promisify(gzip);
// Audited upstream sanitizer bundled as CJS for the existing Node 22.11 runtime.
const sanitize = require('./seo-sanitizer.cjs');
const express = require('express');
const ORIGIN = 'https://lanormaexpress.dpdns.org';
const BRAND = 'La Norma Express';
const SHARE_IMAGE = ORIGIN + '/assets/imagenes/lne-compartir-v1.png';
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const safeHtml = value => sanitize(String(value || ''), {
    allowedTags: ['p', 'div', 'span', 'br', 'hr', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 'sup', 'sub', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a'],
    allowedAttributes: { a: ['href', 'title'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'] },
    allowedSchemes: ['https', 'http', 'mailto'], allowProtocolRelative: false,
    transformTags: { h1: 'h2' }
});
// Decode entities through the HTML parser, then escape at the output boundary.
function text(value) {
    let result = '';
    const input = String(value || '').replace(/<\/?(?:p|div|h[1-6]|li|tr|td|th|br)\b[^>]*>/gi, ' ');
    sanitize(input, { allowedTags: [], allowedAttributes: {}, textFilter: chunk => { result += chunk; return chunk; } });
    // textFilter receives escaped text. Decode its output before escaping at the
    // final HTML/JSON boundary; never insert this plain text as raw markup.
    const decoded = result.replace(/&#(x[0-9a-f]+|\d+);|&(amp|lt|gt|quot|apos|nbsp);/gi, (all, number, name) => {
        if (number) { const code = number[0].toLowerCase() === 'x' ? parseInt(number.slice(1), 16) : Number(number); return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''; }
        return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[name.toLowerCase()];
    });
    return decoded.replace(/\s+/g, ' ').trim();
}
const excerpt = (value, length = 165) => { const clean = text(value); return clean.length > length ? `${clean.slice(0, length - 1).trimEnd()}…` : clean; };
const json = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
const iso = value => value && Number.isFinite(Date.parse(value)) && Date.parse(value) <= Date.now() ? new Date(value).toISOString() : null;
const link = (url, label) => `<a href="${escape(url)}">${escape(label)}</a>`;
const articlePath = (norm, row) => `${norm.url}/articulo/${encodeURIComponent(row.numero_articulo)}`;
const readerHtml = (html, styles) => sanitize(String(html || ''), {
    ...(styles ? { allowedStyles: { '*': styles } } : {}),
    allowedTags: sanitize.defaults.allowedTags.filter(tag => tag !== 'script' && tag !== 'style').concat(['img', 'h1']),
    allowedAttributes: { '*': ['style', 'class', 'data-num', 'data-lne-document-header'], a: ['href', 'title'], img: ['src', 'alt', 'width', 'height'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'], ol: ['start', 'type', 'reversed'], li: ['value'] },
    allowedSchemes: ['https', 'http', 'mailto'], allowProtocolRelative: false
});
const readingLength = /^(?:0|\d+(?:\.\d+)?(?:px|pt|em|rem|%))$/;
const articleReadingStyles = {
    display: [/^(?:flex|block|inline|inline-block)$/],
    'flex-direction': [/^(?:row|column)$/],
    'flex-wrap': [/^(?:wrap|nowrap)$/],
    'flex-shrink': [/^[01]$/],
    'align-items': [/^(?:center|start|baseline|flex-start)$/],
    'min-width': [readingLength],
    width: [readingLength],
    'max-width': [readingLength],
    gap: [readingLength],
    'padding-left': [readingLength],
    'margin-left': [readingLength],
    'margin-right': [readingLength],
    'margin-top': [readingLength],
    'margin-bottom': [readingLength],
    'text-indent': [readingLength],
    'text-align': [/^(?:left|right|start|center|justify)$/],
    'line-height': [readingLength, /^[12](?:\.\d+)?$/],
    'font-style': [/^(?:normal|italic)$/],
    'font-weight': [/^(?:normal|bold|[1-9]00)$/],
    color: [/^#[0-9a-f]{3,8}$/i],
    'text-decoration': [/^(?:none|underline|line-through)$/]
};
const ARTICLE_FIELDS = 'id,codigo,numero_articulo,titulo,contenido,tipo:contenido_lne->>tipo,declaracion:contenido_lne->esDeclaracion,estructura,orden,actualizado_en,estado';
// URL-encode the complete value; eq filters are parameterized by PostgREST.
// Wrapping an eq value in quotes would look for literal quotes in its text.
const qualified = value => encodeURIComponent(String(value));

function articleLabel(row) {
    const number = row.estructura?.numero_original || row.numero_articulo;
    const type = row.tipo ?? row.contenido_lne?.tipo ?? 'Artículo';
    if (row.declaracion || row.contenido_lne?.esDeclaracion || row.estructura?.numero_sintetico) return text(row.titulo || row.estructura?.seccion?.titulo || 'Disposición');
    const occurrence = row.estructura?.total_ocurrencias_numero > 1 ? ` (sección ${Number(row.estructura?.seccion_indice || 0) + 1})` : '';
    return `${type ? `${text(type)} ` : ''}${text(number)}${row.titulo ? ` — ${text(row.titulo)}` : ''}${occurrence}`;
}

function createPublicSeo({ root, getConfig, fetchImpl = global.fetch, cacheMs = 60000, sitemapOptions = {} }) {
    const router = express.Router();
    const staticNorms = require(path.join(root, 'normas'));
    const { courses, areas } = require(path.join(root, 'formacion'));
    const shell = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const home = fs.readFileSync(path.join(root, 'pages/home.html'), 'utf8');
    const presentation = require('./public-presentation');
    const visual = require(path.join(root, 'legal-visual-renderer'));
    const summariesRead = require('./summary-documents');
    const template = name => fs.readFileSync(path.join(root, `pages/${name}.html`), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    const templates = Object.fromEntries(['codigo', 'curso', 'formacion'].map(name => [name, template(name)]));
    const imageSizes = new Map();
    function imageSize(src) {
        if (imageSizes.has(src)) return imageSizes.get(src);
        let dimensions = {};
        const filename = path.resolve(root, String(src || '').replace(/^\//, ''));
        if (filename.startsWith(path.join(root, 'assets') + path.sep) && fs.existsSync(filename)) {
            const header = Buffer.alloc(24), fd = fs.openSync(filename, 'r');
            try { fs.readSync(fd, header, 0, 24, 0); } finally { fs.closeSync(fd); }
            if (header.toString('hex', 0, 8) === '89504e470d0a1a0a') dimensions = { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
        }
        imageSizes.set(src, dimensions);
        return dimensions;
    }
    function publicNorms(data) {
        const result = staticNorms.map(n => ({ ...n }));
        data.norms.forEach(row => {
            let norm = result.find(n => n.id === row.codigo || n.slug === row.slug);
            if (norm?.status === 'ready' && norm.contentScript) return;
            const isNew = !norm;
            if (!norm) { norm = { id: row.codigo, icon: 'fa-book', featured: false }; result.push(norm); }
            Object.assign(norm, { slug: row.slug, url: row.url, title: row.nombre, menuLabel: row.nombre, introduction: row.introduccion || '', status: 'ready', dynamic: true });
            if (row.imagen_url) norm.image = { src: row.imagen_url, alt: `Portada de ${row.nombre}`, className: 'intro-portada' };
            const description = String(row.introduccion || '').replace(/\s+/g, ' ').trim();
            if (isNew) norm.homeCard = { title: row.nombre, description: description.length > 150 ? `${description.slice(0,147).trimEnd()}…` : description || 'Legislación publicada en La Norma Express.', image: row.imagen_url || '/assets/imagenes/logo4.png', imageAlt: `Icono de ${row.nombre}` };
        });
        return result.map(norm => ({ ...norm, ...(norm.image ? { image: { ...norm.image, ...imageSize(norm.image.src) } } : {}), ...(norm.homeCard ? { homeCard: { ...norm.homeCard, ...imageSize(norm.homeCard.image) } } : {}) }));
    }
    function bootstrap(data, pageName, extra = {}) {
        return { pageName, normas: data.norms.map(n => ({ codigo: n.codigo, slug: n.slug, nombre: n.nombre, introduccion: n.introduccion, imagen_url: n.imagen_url, icono: n.icon, categoria: n.category })), ...extra };
    }
    const localTopics = new Map(courses.map(course => [course.id, course.contentFile
        ? JSON.parse(fs.readFileSync(path.join(root, course.contentFile.replace(/^\//, '')), 'utf8')) : []]));
    let cache, expires = 0, pending, basicCache, basicExpires = 0, basicPending, normCatalogCache, normCatalogExpires = 0, normCatalogPending;
    const normCache = new Map();
    const normMarkupCache = new Map();
    const compressedNorms = new Map();

    async function read(resource, count = false) {
        const { url, key, dublyoPublic } = getConfig();
        if (dublyoPublic) {
            const projection = 'tipo:contenido_lne->>tipo,declaracion:contenido_lne->esDeclaracion';
            if (!resource.includes(projection)) return dublyoPublic.read(resource);
            const rows = await dublyoPublic.read(resource.replace(projection, 'contenido_lne'));
            for (const row of rows) {
                row.tipo = row.contenido_lne?.tipo ?? null;
                row.declaracion = row.contenido_lne?.esDeclaracion ?? null;
                delete row.contenido_lne;
            }
            return rows;
        }
        const response = await fetchImpl(`${url}/rest/v1/${resource}`, {
            headers: { apikey: key, Authorization: `Bearer ${key}`, ...(count ? { Prefer: 'count=exact' } : {}) }, signal: AbortSignal.timeout(12000)
        });
        if (!response.ok) throw new Error(`Public SEO data unavailable (${response.status})`);
        const rows = await response.json();
        if (!Array.isArray(rows)) throw new Error('Invalid public SEO data');
        const total = response.headers?.get('content-range')?.split('/')[1];
        if (total && /^\d+$/.test(total)) Object.defineProperty(rows, 'total', { value: Number(total) });
        return rows;
    }
    async function all(resource) {
        const rows = await read(`${resource}&limit=1000&offset=0`, true);
        if (Number.isSafeInteger(rows.total)) {
            if (rows.total > 100000) throw new Error('Public SEO pagination limit exceeded');
            if (rows.length < Math.min(1000, rows.total)) throw new Error('Unexpected public API page limit');
            // Bound concurrency; avoid serial network round trips for 5,000+ rows.
            const offsets = Array.from({ length: Math.max(0, Math.ceil(rows.total / 1000) - 1) }, (_, i) => (i + 1) * 1000);
            for (let i = 0; i < offsets.length; i += 4) {
                const pages = await Promise.all(offsets.slice(i, i + 4).map(offset => read(`${resource}&limit=1000&offset=${offset}`)));
                pages.forEach(page => rows.push(...page));
            }
            if (rows.length !== rows.total) throw new Error('Public catalog changed during pagination; retry');
            return rows;
        }
        if (rows.length < 1000) return rows;
        for (let offset = 1000; ; offset += 1000) {
            const page = await read(`${resource}&limit=1000&offset=${offset}`);
            rows.push(...page);
            if (page.length < 1000) return rows;
            if (offset >= 99000) throw new Error('Public SEO pagination limit exceeded');
        }
    }
    function descriptor(row) {
        const existing = staticNorms.find(n => n.slug === row.slug || n.id === row.codigo);
        return { ...existing, ...row, title: existing?.displayTitle || existing?.menuLabel || row.nombre, introduction: row.introduccion || existing?.introduction || '', url: `/legislacion/${row.slug}` };
    }
    async function normCatalog(refresh = false) {
        if (!refresh && normCatalogCache && Date.now() < normCatalogExpires) return normCatalogCache;
        if (!normCatalogPending) normCatalogPending = all('normas_legales?select=codigo,nombre,slug,introduccion,actualizado_en,estado&estado=eq.publicado&order=codigo.asc')
            .then(rows => {
                normCatalogCache = rows.filter(n => n.estado === 'publicado' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(n.slug)).map(descriptor);
                normCatalogExpires = Date.now() + cacheMs;
                return normCatalogCache;
            }).finally(() => { normCatalogPending = null; });
        return normCatalogPending;
    }
    async function basicCatalog() {
        if (basicCache && Date.now() < basicExpires) return basicCache;
        if (!basicPending) basicPending = (async () => {
            const [normRows, summaries] = await Promise.all([
                normCatalog(),
                getConfig().dublyoPool ? getConfig().dublyoPool.query('SELECT id,course_id,title,template_name,published_at, length(trim(regexp_replace(preview_html, \'<[^>]*>\', \'\', \'g\'))) >= 40 AS has_content FROM lne_operational_20261111.summary_publications ORDER BY id').then(r=>r.rows) : all('summary_publications?select=id,course_id,title,template_name,preview_html,published_at&order=id.asc')
            ]);
            basicCache = {
                norms: normRows,
                summaries: summaries.filter(s => courses.some(c => c.id === s.course_id) && (s.has_content ?? text(s.preview_html).length >= 40))
            };
            basicExpires = Date.now() + cacheMs;
            return basicCache;
        })().finally(() => { basicPending = null; });
        return basicPending;
    }
    function eligible(rows) {
        return rows.filter(row => {
            if (row.estado !== 'publicado' || !row.numero_articulo) return false;
            row.plainText = text(row.contenido);
            return row.plainText.length >= 20;
        });
    }
    function duplicateRows(norm, rows) {
        const seen = new Map(), duplicates = new Map();
        rows.forEach(row => {
            const hash = crypto.createHash('sha256').update(row.plainText || text(row.contenido)).digest('hex');
            if (seen.has(hash)) duplicates.set(articlePath(norm, row), articlePath(norm, seen.get(hash)));
            else seen.set(hash, row);
        });
        return duplicates;
    }
    async function normArticles(norm, fresh) {
        const previous = normCache.get(norm.codigo);
        if (!fresh && previous && Date.now() < previous.expires) return previous.rows;
        const publicRows = await all(`articulos_legales?select=${ARTICLE_FIELDS}&codigo=eq.${qualified(norm.codigo)}&estado=eq.publicado&order=orden.asc,id.asc`);
        const rows = eligible(publicRows);
        Object.defineProperty(rows, 'publicRows', { value: publicRows });
        if (normCache.size >= 16 && !normCache.has(norm.codigo)) normCache.delete(normCache.keys().next().value);
        normCache.set(norm.codigo, { rows, expires: Date.now() + cacheMs });
        return rows;
    }
    async function readNormOverview(norm) {
        const started = performance.now();
        const { dublyoPool, dublyoPublic } = getConfig();
        if (dublyoPool && dublyoPublic) {
            try {
                // A single snapshot enforces publication on both the norm and every article.
                const { rows: publicRows } = await dublyoPool.query(`
                    SELECT a.id, a.codigo, a.numero_articulo, a.titulo, a.contenido,
                           a.contenido_lne->>'tipo' AS tipo,
                           a.contenido_lne->'esDeclaracion' AS declaracion,
                           a.estructura, a.orden, a.actualizado_en, a.estado
                    FROM lne_operational_20261111.articulos_legales AS a
                    JOIN lne_operational_20261111.normas_legales AS n ON n.codigo = a.codigo
                    WHERE a.codigo = $1 AND a.estado = 'publicado' AND n.estado = 'publicado'
                    ORDER BY a.orden ASC NULLS LAST, a.id ASC`, [norm.codigo]);
                const rows = eligible(publicRows);
                Object.defineProperty(rows, 'publicRows', { value: publicRows });
                return [publicRows.length > 0, rows, 'law-db;dur=' + Math.round(performance.now() - started)];
            } catch (error) {
                console.warn('[public-seo] Legislación: se usará el lector HTTP.', error.code || 'query_failed');
            }
        }
        const [liveNorm, rows] = await Promise.all([
            read(`normas_legales?select=codigo,estado&codigo=eq.${qualified(norm.codigo)}&estado=eq.publicado&limit=1`),
            normArticles(norm, true)
        ]);
        return [liveNorm.length > 0, rows, 'law-http;dur=' + Math.round(performance.now() - started)];
    }

    async function catalog() {
        if (cache && Date.now() < expires) return cache;
        if (!pending) pending = (async () => {
            const [basic, articleRows] = await Promise.all([
                basicCatalog(),
                getConfig().dublyoPool ? getConfig().dublyoPool.query({ text: `SELECT id,codigo,numero_articulo,titulo,contenido,contenido_lne->>'tipo' AS tipo,contenido_lne->'esDeclaracion' AS declaracion,estructura,orden,actualizado_en,estado FROM lne_operational_20261111.articulos_legales WHERE estado='publicado' ORDER BY codigo,orden,id`, query_timeout:10000 }).then(r=>r.rows) : all(`articulos_legales?select=${ARTICLE_FIELDS}&estado=eq.publicado&order=codigo.asc,orden.asc,id.asc`)
            ]);
            const norms = basic.norms;
            const rowsByCode = new Map();
            norms.forEach(n => rowsByCode.set(n.codigo, []));
            for(let i=0;i<articleRows.length;i+=40) {
                eligible(articleRows.slice(i,i+40)).forEach(row => rowsByCode.get(row.codigo)?.push(row));
                await new Promise(resolve=>setImmediate(resolve));
            }
            const duplicates = new Map();
            norms.forEach(n => {
                for (const [from, to] of duplicateRows(n, rowsByCode.get(n.codigo) || [])) duplicates.set(from, to);
            });
            cache = { norms: norms.filter(n => rowsByCode.get(n.codigo).length), rowsByCode, duplicates, summaries: basic.summaries };
            expires = Date.now() + Math.max(cacheMs,300000);
            return cache;
        })().finally(() => { pending = null; });
        return pending;
    }
    function topics(course) { return localTopics.get(course.id) || []; }
    function topicContent(topic) {
        // Only local resources already exposed by the public course registry.
        let html = topic.contenido ? `<p>${escape(topic.contenido)}</p>` : '';
        if (topic.htmlFile && !/^https?:/i.test(topic.htmlFile)) {
            const file = path.resolve(root, topic.htmlFile.replace(/^\//, ''));
            if (file.startsWith(path.join(root, 'data') + path.sep) && fs.existsSync(file)) html += safeHtml(fs.readFileSync(file, 'utf8'));
        }
        return html;
    }
    function courseHasContent(course, data) {
        return topics(course).some(t => text(topicContent(t)).length >= 40) || data.summaries.some(s => s.course_id === course.id);
    }
    function page(url, title, description, html, options = {}) {
        return { url, title: title.includes(BRAND) ? title : `${title} | ${BRAND}`, description: excerpt(description), html, status: 200, index: true, type: 'WebPage', ...options };
    }
    function problem(status) {
        const unavailable = status === 503;
        return page('/', unavailable ? 'Contenido temporalmente no disponible' : 'Página no encontrada', unavailable ? 'Intenta nuevamente en unos minutos.' : 'La página solicitada no existe.', `<section class="container"><h1>${unavailable ? 'Contenido temporalmente no disponible' : 'Página no encontrada'}</h1><p>${link('/', 'Volver a La Norma Express')}</p></section>`, { status, index: false, standalone: true });
    }
    function list(items) { return `<ul>${items.map(([url, label]) => `<li>${link(url, label)}</li>`).join('')}</ul>`; }
    function breadcrumbs(items) { return `<nav aria-label="Ruta de navegación">${items.map(([url, label]) => link(url, label)).join(' / ')}</nav>`; }
    const collection = (url, title, description, body, opts = {}) => page(url, title, description, `<section class="container"><h1>${escape(title)}</h1><p>${escape(description)}</p>${body}</section>`, { type: 'CollectionPage', ...opts });

    const bundledNorms = staticNorms.filter(norm => norm.status === 'ready' && norm.contentScript)
        .map(norm => descriptor({ codigo: norm.id, slug: norm.slug, nombre: norm.title }));
    const bundledArticles = new Map();

    function localArticles(norm) {
        if (bundledArticles.has(norm.slug)) return bundledArticles.get(norm.slug);
        const filename = path.join(root, norm.contentScript.split('?')[0].replace(/^\//, ''));
        const variables = norm.dataVariables.map(name => `typeof ${name} !== 'undefined' && ${name}`).join(' || ');
        // Run only the public scripts explicitly listed in the checked-in registry.
        const sections = vm.runInNewContext(fs.readFileSync(filename, 'utf8') + '\n;' + variables,
            Object.create(null), { filename, timeout: 1000 });
        if (!Array.isArray(sections)) throw new Error('Bundled legal content is missing');
        const totals = new Map(), occurrences = new Map();
        const sourceRows = [];
        for (const [sectionIndex, section] of sections.entries()) {
            const { articulos = [], ...heading } = section;
            for (const article of articulos) {
                const number = String(article.numero ?? '').trim();
                const key = number || 'SIN-NUMERO';
                totals.set(key, (totals.get(key) || 0) + 1);
                sourceRows.push({
                    numero_articulo: key, titulo: article.titulo, contenido: article.texto,
                    contenido_lne: article, estado: 'publicado', orden: sourceRows.length + 1,
                    estructura: { seccion: heading, seccion_indice: sectionIndex,
                        numero_original: number, numero_sintetico: !number }
                });
            }
        }
        for (const row of sourceRows) {
            const key = row.numero_articulo;
            const occurrence = (occurrences.get(key) || 0) + 1;
            occurrences.set(key, occurrence);
            Object.assign(row.estructura, { total_ocurrencias_numero: totals.get(key), ocurrencia_numero: occurrence });
            if (totals.get(key) > 1) row.numero_articulo += '#' + occurrence;
        }
        const rows = eligible(sourceRows);
        Object.defineProperty(rows, 'publicRows', { value: sourceRows });
        bundledArticles.set(norm.slug, rows);
        return rows;
    }

    async function resolve(rawPath) {
        try {
            return await resolvePage(rawPath);
        } catch (error) {
            const pathname = new URL(rawPath, ORIGIN).pathname.replace(/\/+$/, '') || '/';
            const normPath = pathname.split('/articulo/')[0];
            if (pathname !== '/' && pathname !== '/legislacion' &&
                !bundledNorms.some(norm => norm.url === normPath.toLowerCase())) throw error;
            return resolvePage(rawPath, true);
        }
    }

    async function resolvePage(rawPath, bundled = false) {
        const target = new URL(rawPath, ORIGIN);
        let pathname;
        try { pathname = decodeURI(target.pathname); } catch (_) { return problem(404); }
        const clean = pathname.replace(/\/+$/, '') || '/';
        // Unknown paths never query the database or turn into an app-shell 200.
        const known = clean === '/' || clean === '/legislacion' || clean === '/formacion'
            || /^\/legislacion\/[^/]+(?:\/articulo\/[^/]+)?$/.test(clean)
            || /^\/formacion\/[^/]+(?:\/(?:tema|resumen)\/[^/]+)?$/.test(clean);
        if (!known) return problem(404);
        // The brand homepage and courses never wait for the global article scan.
        // That heavier read is reserved for sitemap generation.
        const standaloneMaterial = /^\/formacion\/[^/]+\/(?:tema|resumen)\//.test(clean);
        const coursePage = courses.some(course => course.route.toLowerCase() === clean.toLowerCase());
        const data = bundled ? { norms: bundledNorms, summaries: [] } : standaloneMaterial || coursePage ? { norms: [], summaries: [] } : clean === '/' || clean.startsWith('/legislacion') ? { norms: await normCatalog(), summaries: [] } : await basicCatalog();
        const readyCourses = clean.startsWith('/formacion') ? courses.filter(c => courseHasContent(c, data)) : [];
        const readyAreas = areas.filter(a => readyCourses.some(c => c.area === a.id));
        let result;
        if (clean === '/') {
            const body = home.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
            result = page('/', 'La Norma Express: legislación y formación jurídica del Perú', 'Consulta la Constitución Política del Perú, códigos, leyes, artículos legales y materiales de formación jurídica en La Norma Express.', body, { type: 'WebSite' });
            result.bootstrap = bootstrap(data, 'home');
        } else if (clean === '/legislacion') {
            result = collection(clean, 'Legislación peruana', 'Constitución, códigos y leyes publicados en La Norma Express.', list(data.norms.map(n => [n.url, n.title])), { standalone: true });
        } else if (clean === '/formacion' || readyAreas.some(a => a.route === clean) || areas.some(a => a.route === clean)) {
            const area = areas.find(a => a.route === clean);
            const selected = readyCourses.filter(c => !area || c.area === area.id);
            result = collection(clean, area?.name || 'Formación Jurídica', area?.description || 'Cursos y materiales públicos para estudiar Derecho en La Norma Express.', list(selected.map(c => [c.route, c.name])), { index: selected.length > 0 });
            result.html = templates.formacion.replace('<div id="formacion-area-grid" class="formacion-area-grid"></div>', `<div id="formacion-area-grid" class="formacion-area-grid">${presentation.areaCards(areas)}</div>`);
            if (area) result.html = result.html.replace('class="curso-modal-overlay formacion-area-modal" aria-hidden="true"', 'class="curso-modal-overlay formacion-area-modal active" aria-hidden="false"')
                .replace('<h2 id="formacion-area-title"></h2>', `<h2 id="formacion-area-title">${escape(area.name)}</h2>`)
                .replace('<p id="formacion-area-description"></p>', `<p id="formacion-area-description">${escape(area.description)}</p>`)
                .replace('<div id="formacion-area-courses" class="formacion-course-grid"></div>', `<div id="formacion-area-courses" class="formacion-course-grid">${presentation.courseCards(courses.filter(c => c.area === area.id))}</div>`);
            result.bootstrap = bootstrap(data, 'formacion');
        } else if (clean.startsWith('/legislacion/')) {
            const match = /^\/legislacion\/([^/]+)(?:\/articulo\/([^/]+))?$/.exec(clean);
            let norm = data.norms.find(n => n.slug.toLowerCase() === match[1].toLowerCase());
            if (!norm && !bundled && /^[a-z0-9-]+$/i.test(match[1])) {
                const fresh = await normCatalog(true);
                data.norms = fresh;
                norm = fresh.find(n => n.slug.toLowerCase() === match[1].toLowerCase());
            }
            const preparing = staticNorms.find(n => n.url.toLowerCase() === clean.toLowerCase() && n.status !== 'ready');
            if (!norm) return preparing ? collection(preparing.url, preparing.displayTitle || preparing.title, 'Contenido en preparación.', '', { index: false }) : problem(404);
            // Recheck publication on every document response. A cached sitemap is
            // bounded to 60s, but a withdrawn document must not serve cached text.
            let number = match[2];
            if (!number && target.searchParams.has('art')) number = encodeURIComponent(target.searchParams.get('art'));
            let published, rows, overviewTiming;
            if (bundled) {
                published = true;
                rows = localArticles(norm);
            } else if (!number || (getConfig().dublyoPool && getConfig().dublyoPublic)) {
                [published, rows, overviewTiming] = await readNormOverview(norm);
            } else {
                const [liveNorm, articleRows] = await Promise.all([
                    read(`normas_legales?select=codigo,estado&codigo=eq.${qualified(norm.codigo)}&estado=eq.publicado&limit=1`),
                    normArticles(norm, false)
                ]);
                published = liveNorm.length > 0;
                rows = articleRows;
            }
            if (!published) return problem(404);
            const duplicates = duplicateRows(norm, rows);
            if (number) {
                try { number = decodeURIComponent(number); } catch (_) { return problem(404); }
                const fresh = bundled || overviewTiming?.startsWith('law-db;')
                    ? rows.filter(row => row.numero_articulo === number)
                    : await read(`articulos_legales?select=numero_articulo,titulo,contenido,contenido_lne,estructura,actualizado_en,estado&codigo=eq.${qualified(norm.codigo)}&numero_articulo=eq.${qualified(number)}&estado=eq.publicado&limit=1`);
                const article = fresh[0];
                if (!article || text(article.contenido).length < 20) return problem(404);
                const url = articlePath(norm, article), duplicate = duplicates.get(url);
                if (duplicate) return { redirect: duplicate };
                if (!match[2]) return { redirect: url };
                const label = articleLabel(article);
                const index = rows.findIndex(r => r.numero_articulo === article.numero_articulo);
                const neighbours = [[rows[index - 1], 'Artículo anterior'], [rows[index + 1], 'Artículo siguiente']];
                const related = neighbours.filter(([row]) => row).map(([row, direction]) =>
                    `<a class="standalone-law-neighbour" href="${escape(articlePath(norm, row))}"><span>${direction}</span><strong>${escape(articleLabel(row))}</strong></a>`
                ).join('');
                result = page(url, `${label} — ${norm.title}`, `${label}. ${norm.title}. ${text(article.contenido)}`, `<section class="container container-ley standalone-law-article"><p class="standalone-law-norm">${escape(norm.displayTitle || norm.nombre || norm.title)}</p><article class="standalone-law-paper"><h1>${escape(label)}</h1><div class="articulo-texto">${readerHtml(article.contenido, articleReadingStyles)}</div></article><nav class="standalone-law-links" aria-label="Navegación de la norma">${related ? `<div class="standalone-law-adjacent">${related}</div>` : ''}<a class="standalone-law-full" href="${escape(norm.url)}">Ver la norma completa <span aria-hidden="true">→</span></a></nav></section>`, { standalone: true, type: 'Legislation', parent: norm.url, modified: iso(article.actualizado_en) });
                result.overviewTiming = overviewTiming;
            } else {
                // Overview rows were just fetched with fresh publication filters.
                if (!rows.length) return problem(404);
                result = page(norm.url, /perú/i.test(norm.title) ? norm.title : `${norm.title} del Perú`, `${norm.title}: consulta su texto, artículos y disposiciones publicados. ${text(norm.introduction)}`, '', { type: 'Legislation', articleLinks: rows.map(r => ({ number: String(r.estructura?.numero_original || r.numero_articulo).toLowerCase(), url: duplicates.get(articlePath(norm, r)) || articlePath(norm, r) })) });
                const documentRows = rows.publicRows || rows;
                const publishedCover = documentRows[0]?.estructura?.publicacion?.imagen_url;
                const shown = publicNorms({ norms: [{ ...norm, imagen_url: publishedCover }] }).find(n => n.slug === norm.slug);
                const revision = crypto.createHash('sha256').update(JSON.stringify([norm.url, shown.title, documentRows])).digest('hex');
                let linkedMarkup = normMarkupCache.get(norm.codigo)?.revision === revision
                    ? normMarkupCache.get(norm.codigo).html : undefined;
                if (linkedMarkup === undefined) {
                    const groups = [], byGroup = new Map();
                    for (const [index, row] of documentRows.entries()) {
                        const section = row.estructura?.seccion || {};
                        const key = Number.isInteger(row.estructura?.seccion_indice) ? `source:${row.estructura.seccion_indice}` : Number.isInteger(section.grupo) ? `group:${section.grupo}` : JSON.stringify([section.titulo || '', section.capitulo || '', Boolean(section.nuevaHoja)]);
                        let group = byGroup.get(key);
                        if (!group) { group = { ...section, titulo: section.titulo || '', capitulo: section.capitulo || '', articulos: [] }; byGroup.set(key, group); groups.push(group); }
                        const content = row.contenido_lne || { tipo: row.tipo, esDeclaracion: row.declaracion };
                        const number = row.estructura?.total_ocurrencias_numero > 1 && row.numero_articulo === `${row.estructura.numero_original}#${row.estructura.ocurrencia_numero}` ? row.estructura.numero_original : String(row.numero_articulo || '');
                        group.articulos.push({ ...content, tipo: content.tipo ?? 'Artículo', numero: escape(number), titulo: escape(row.titulo || ''), texto: row.contenido, orden: row.orden ?? index + 1 });
                    }
                    const markup = readerHtml(visual.buildNormHtml(shown, groups));
                    let articleIndex = 0;
                    const numberedRows = documentRows.filter(r => !(r.declaracion || r.contenido_lne?.esDeclaracion));
                    const indexedNumbers = new Set(rows.map(row => row.numero_articulo));
                    linkedMarkup = markup.replace(/(<span class="articulo-num"[^>]*>)([\s\S]*?)(<\/span>)/g, (match, open, label, close) => {
                        const row = numberedRows[articleIndex++];
                        return row && indexedNumbers.has(row.numero_articulo) ? `${open}<a data-seo-article="true" style="color: inherit; text-decoration: none;" href="${escape(duplicates.get(articlePath(norm, row)) || articlePath(norm, row))}">${label}</a>${close}` : match;
                    });
                    if (normMarkupCache.size >= 12 && !normMarkupCache.has(norm.codigo)) normMarkupCache.delete(normMarkupCache.keys().next().value);
                    normMarkupCache.set(norm.codigo, { revision, html: linkedMarkup });
                }
                result.html = templates.codigo.replace('<div id="norma-introduccion"></div>', `<div id="norma-introduccion">${presentation.introduction(shown)}</div>`).replace('<div id="contenedor-leyes" class="contenido-ley"></div>', `<div id="contenedor-leyes" class="contenido-ley">${linkedMarkup}</div>`);
                result.bootstrap = bootstrap(data, 'codigo');
                result.overviewTiming = overviewTiming;
            }
        } else {
            const match = /^\/formacion\/([^/]+)(?:\/(tema|resumen)\/([^/]+))?$/.exec(clean);
            const course = courses.find(c => c.slug.toLowerCase() === match[1].toLowerCase());
            if (!course) return problem(404);
            const courseTopics = topics(course).filter(t => text(topicContent(t)).length >= 40);
            if (match[2]) {
                let content, title, modified, url;
                if (match[2] === 'tema') {
                    const topic = courseTopics.find(t => String(t.id) === match[3]);
                    if (!topic) return problem(404);
                    content = topicContent(topic); title = topic.titulo; url = `${course.route}/tema/${encodeURIComponent(topic.id)}`;
                } else {
                    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(match[3])) return problem(404);
                    const fresh = await summariesRead.publicPublication(getConfig, match[3], course.id, fetchImpl);
                    const summary = fresh[0];
                    if (!summary || text(summary.preview_html).length < 40) return problem(404);
                    const canvas=require('./summary-public-view').isCanvasPublication(summary.preview_html);
                    content = `<div class="lne-summary-viewport"><iframe class="lne-summary-public-frame${canvas?' lne-summary-canvas-frame':''}" title="${escape(summary.title||summary.template_name)}" sandbox="allow-same-origin" src="/api/formation/summaries/${summary.id}/view"></iframe></div><noscript>${safeHtml(summary.preview_html)}</noscript>`; title = summary.title || summary.template_name;
                    modified = iso(summary.published_at); url = `${course.route}/resumen/${summary.id}`;
                }
                result = page(url, `${text(title)} — ${course.name}`, `${text(title)}. ${text(content)}`, `<section class="container">${breadcrumbs([['/', BRAND], ['/formacion', 'Formación Jurídica'], [course.route, course.name]])}<article><h1>${escape(text(title))}</h1>${content}</article><p>${link(course.route, `Volver a ${course.name}`)}</p></section>`, { standalone: true, type: 'LearningResource', modified, parent: course.route });
            } else {
                const published = await summariesRead.publicTopics(getConfig, course.id, fetchImpl, { timeoutMs: 4000 }).catch(() => null);
                result = page(course.route, course.name, `Materiales de ${course.name} en La Norma Express. ${course.shortDescription || ''}`, '', { type: 'Course', index: courseTopics.length > 0 || Boolean(published?.length) });
                const initialTopics = [...(published || []), ...topics(course)].map(topic => ({ ...topic,
                    publicUrl: topic.publicationId ? `${course.route}/resumen/${topic.publicationId}`
                        : courseTopics.some(t => String(t.id) === String(topic.id)) ? `${course.route}/tema/${encodeURIComponent(topic.id)}` : null
                }));
                const content = initialTopics.length ? `<div class="formacion-topic-grid">${presentation.topicCards(initialTopics, course)}</div>` : `<div class="formacion-course-empty"><svg class="formacion-icon" viewBox="0 0 64 64" aria-hidden="true"><use href="/assets/iconos/formacion.svg#${escape(course.icon)}"></use></svg><p>Contenido en preparación</p></div>`;
                result.html = templates.curso.replace('<h1 id="formacion-course-title"></h1>', `<h1 id="formacion-course-title">${escape(course.name)}</h1>`).replace('<p id="formacion-course-description"></p>', `<p id="formacion-course-description">${escape(course.courseDescription || course.shortDescription || 'Selecciona un tema para revisar su contenido.')}</p>`).replace('<div id="formacion-course-content"></div>', `<div id="formacion-course-content">${content}</div>`);
                if (!published && !initialTopics.length) result.html = result.html.replace('Contenido en preparación','Cargando los materiales del curso…');
                result.bootstrap = bootstrap(data, 'curso', published ? { courseTopics: initialTopics } : {});
            }
        }
        if (!result.bootstrap) result.bootstrap = bootstrap(data, 'document');
        if (pathname !== result.url && target.pathname !== result.url) return { redirect: result.url + target.search };
        return result;
    }

    function structured(page) {
        const url = ORIGIN + page.url;
        const graph = [
            { '@type': 'Organization', '@id': ORIGIN + '/#organization', name: BRAND, url: ORIGIN + '/', logo: ORIGIN + '/assets/imagenes/logo.png' },
            { '@type': 'WebSite', '@id': ORIGIN + '/#website', name: BRAND, url: ORIGIN + '/', inLanguage: 'es-PE', publisher: { '@id': ORIGIN + '/#organization' } },
            { '@type': page.type === 'WebSite' ? 'WebPage' : page.type, '@id': url + '#content', url, name: page.title, description: page.description, inLanguage: 'es-PE', isPartOf: { '@id': ORIGIN + '/#website' }, ...(page.type === 'Legislation' ? { jurisdiction: 'Perú' } : {}), ...(page.type === 'Course' ? { provider: { '@id': ORIGIN + '/#organization' } } : {}) }
        ];
        if (page.parent) graph[2].isPartOf = { '@id': ORIGIN + page.parent + '#content' };
        // Data timestamps are not legislative enactment/validity dates.
        if (page.modified) graph[2].dateModified = page.modified;
        if (page.url !== '/') graph.push({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: BRAND, item: ORIGIN + '/' }, ...(page.parent ? [{ '@type': 'ListItem', position: 2, name: page.parent.startsWith('/legislacion') ? 'Norma' : 'Curso', item: ORIGIN + page.parent }] : []), { '@type': 'ListItem', position: page.parent ? 3 : 2, name: page.title, item: url }] });
        return { '@context': 'https://schema.org', '@graph': graph };
    }
    function metadata(page) {
        return { url: page.url, title: page.title, description: page.description, index: page.index, status: page.status, standalone: !!page.standalone, structured: page.index ? structured(page) : null, articleLinks: page.articleLinks || [] };
    }
    function render(page) {
        const { articleLinks, ...meta } = metadata(page), canonical = ORIGIN + page.url;
        const section = page.url.split('/')[1];
        const activeControl = { legislacion: 'legislacion-menu', formacion: 'formacion-menu' }[section];
        const header = activeControl
            ? shell.replace('aria-controls="' + activeControl + '"', 'aria-controls="' + activeControl + '" aria-current="true"')
            : section === 'noticias'
                ? shell.replace('class="header-news" href="/noticias"', 'class="header-news" href="/noticias" aria-current="page"')
                : shell;
        const head = `<meta name="description" content="${escape(page.description)}">\n<meta name="robots" content="${page.index ? 'index,follow' : 'noindex,follow'}">\n${page.status === 200 ? `<link rel="canonical" href="${escape(canonical)}">` : ''}
<meta property="og:site_name" content="${BRAND}"><meta property="og:locale" content="es_PE"><meta property="og:type" content="${page.socialType || 'website'}"><meta property="og:title" content="${escape(page.title)}"><meta property="og:description" content="${escape(page.description)}"><meta property="og:url" content="${escape(canonical)}">
<meta name="twitter:card" content="${page.shareImage ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${escape(page.title)}"><meta name="twitter:description" content="${escape(page.description)}">
<script id="lne-seo-data" type="application/json">${json(meta)}</script>${meta.structured ? `<script id="lne-jsonld" type="application/ld+json">${json(meta.structured)}</script>` : ''}`;
        const imageUrl = page.shareImage ? new URL(page.shareImage.url, ORIGIN).href : SHARE_IMAGE;
        const imageHead = page.shareImage === null ? '' : `<meta property="og:image" content="${escape(imageUrl)}">
<meta property="og:image:alt" content="${escape(page.shareImage?.alt || BRAND)}"><meta name="twitter:image" content="${escape(imageUrl)}">
${page.shareImage ? '' : '<meta property="og:image:type" content="image/png"><meta property="og:image:width" content="720"><meta property="og:image:height" content="720">'}`;
        return header.replace('<body class="home-page">', page.url === '/' ? '<body class="home-page">' : '<body class="home-page library-page">')
            .replace('<html lang="es">', `<html lang="es" data-lne-document="${page.standalone ? 'true' : 'false'}">`)
            .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escape(page.title)}</title>`)
            .replace('</head>', () => head + imageHead + (page.bootstrap ? `<script id="lne-bootstrap" type="application/json">${json({ ...page.bootstrap, path: page.url })}</script>` : '') + '\n</head>')
            .replace(/(<main id="app-content"[^>]*>)[\s\S]*?<\/main>/, (_match, opening) => `${opening}${page.html}</main>`)
            .replace('<div class="nav-panel" id="legislacion-menu" hidden></div>', () => {
                const featured = staticNorms.filter(norm => norm.featured).sort((a, b) => a.featuredOrder - b.featuredOrder);
                return '<div class="nav-panel" id="legislacion-menu" hidden>' + featured.map(norm => link(norm.url, norm.menuLabel || norm.title)).join('') + '</div>';
            });
    }
    async function sitemapEntries() {
        const data = await catalog();
        const entries = [{ url: '/' }, { url: '/legislacion' }, { url: '/formacion' }];
        for (const norm of data.norms) {
            entries.push({ url: norm.url });
            for (const row of data.rowsByCode.get(norm.codigo)) if (!data.duplicates.has(articlePath(norm, row))) entries.push({ url: articlePath(norm, row), modified: iso(row.actualizado_en) });
        }
        for (const area of areas) if (courses.some(c => c.area === area.id && courseHasContent(c, data))) entries.push({ url: area.route });
        for (const course of courses.filter(c => courseHasContent(c, data))) {
            entries.push({ url: course.route });
            for (const topic of topics(course).filter(t => text(topicContent(t)).length >= 40)) entries.push({ url: `${course.route}/tema/${encodeURIComponent(topic.id)}` });
        }
        for (const summary of data.summaries) entries.push({ url: `${courses.find(c => c.id === summary.course_id).route}/resumen/${summary.id}`, modified: iso(summary.published_at) });
        return entries;
    }
    router.get('/robots.txt', (_req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nAllow: /api/public/\nAllow: /api/formation/summaries\nDisallow: /admin\nDisallow: /api/\nDisallow: /tests/\nDisallow: /lib/\nDisallow: /migration/\nDisallow: /scripts/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`));
    const sitemapCache = require('./sitemap-cache').createSitemapCache({ root, generate: sitemapEntries, ...sitemapOptions });
    router.get(['/sitemap.xml', '/sitemap-:revision-:part.xml'], sitemapCache.serve);
    router.get('/sitemaps/:part.xml', sitemapCache.serve);
    router.get('/api/public/seo', async (req, res) => {
        try {
            if (typeof req.query.path !== 'string' || !req.query.path.startsWith('/') || req.query.path.startsWith('//') || req.query.path.length > 1500) return res.status(400).json({ error: 'Ruta inválida.' });
            const page = await resolve(req.query.path);
            return res.set('Cache-Control', 'no-store').json(page.redirect ? { redirect: page.redirect } : metadata(page));
        } catch (_) { return res.status(503).set('Cache-Control', 'no-store').json(metadata(problem(503))); }
    });
    router.get('*', async (req, res, next) => {
        if (req.path.startsWith('/api/') || req.path.startsWith('/admin') || req.path.startsWith('/tests/')) return next();
        if (req.path.startsWith('/pages/') || req.path.startsWith('/data/') || (/\.[a-z0-9]+$/i.test(req.path) && !/^\/legislacion\/[^/]+\/articulo\//.test(req.path))) { res.set('X-Robots-Tag', 'noindex'); return next(); }
        try {
            const page = await resolve(req.originalUrl);
            if (page.redirect) return res.redirect(301, page.redirect);
            res.set('Cache-Control', 'no-store');
            if (!page.index) res.set('X-Robots-Tag', 'noindex, follow');
            if (page.status === 503) res.set('Retry-After', '60');
            const html = render(page);
            res.vary('Accept-Encoding');
            if (page.overviewTiming) res.set('Server-Timing', page.overviewTiming);
            if (html.length > 1024 && req.acceptsEncodings('gzip', 'identity') === 'gzip') {
                const key = page.overviewTiming ? page.url : null;
                let entry = key && compressedNorms.get(key);
                if (!entry || entry.html !== html) {
                    entry = { html, bytes: compress(html, { level: 3 }) };
                    if (key) {
                        if (compressedNorms.size >= 4 && !compressedNorms.has(key)) compressedNorms.delete(compressedNorms.keys().next().value);
                        compressedNorms.set(key, entry);
                        entry.bytes.catch(() => { if (compressedNorms.get(key) === entry) compressedNorms.delete(key); });
                    }
                }
                const compressed = await entry.bytes;
                return res.status(page.status).type('html').set('Content-Encoding', 'gzip').send(compressed);
            }
            return res.status(page.status).type('html').send(html);
        } catch (_) { return res.status(503).set({ 'Retry-After': '60', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' }).type('html').send(render(problem(503))); }
    });
    function bundledLegalArticles(slug) {
        const norm = bundledNorms.find(item => item.slug === slug);
        return norm ? localArticles(norm).publicRows : [];
    }

    return { router, resolve, render, sitemapEntries, catalog, sitemapCache, bundledLegalArticles };
}
module.exports = { createPublicSeo, safeHtml, text, articleLabel, ORIGIN };
