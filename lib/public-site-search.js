'use strict';

const express = require('express');
const { areas, courses } = require('../formacion');
const schema = 'lne_operational_20261111';
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const courseById = new Map(courses.map(course => [course.id, course]));
const fold = expression => "translate(lower(coalesce(" + expression + ",'')), 'áéíóúüñ', 'aeiouun')";
const matches = expression => fold(expression) + ' LIKE ALL($1::text[])';
const titleOrder = expression => 'CASE WHEN ' + fold(expression) + ' = $2 THEN 0 WHEN ' + fold(expression) + " LIKE $2 || '%' THEN 1 WHEN " + matches(expression) + ' THEN 2 ELSE 3 END';
const localEntries = [
    ...areas.map(area => ({ g:'formation', k:'area', t:area.name, r:area.route })),
    ...courses.map(course => ({ g:'formation', k:'course', t:course.name, r:course.route }))
];
for (const course of courses.filter(course => course.contentFile)) {
    const topics = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', course.contentFile.replace(/^\//,'')), 'utf8');
    for (const topic of JSON.parse(topics)) {
        localEntries.push({ g:'materials', k:'material', t:topic.titulo, p:course.name, r:course.route+'?class='+encodeURIComponent(topic.id) });
    }
}

module.exports = function createPublicSearch(pool) {
    const router = express.Router();
    const queryPublications = includeBody => {
        const searchFields = (metadata, body) =>
            matches("concat_ws(' '," + metadata + (includeBody ? ',' + body : '') + ")");
        return `
        (SELECT 'norma' AS kind,n.nombre AS title,n.slug AS slug,NULL::text AS number,NULL::text AS parent
         FROM ${schema}.normas_legales n WHERE n.estado='publicado'
            AND ${searchFields("n.nombre,replace(n.slug,'-',' ')",'n.introduccion')}
            AND EXISTS (SELECT 1 FROM ${schema}.articulos_legales a WHERE a.codigo=n.codigo AND a.estado='publicado')
         ORDER BY ${titleOrder('n.nombre')},n.nombre LIMIT 4)
        UNION ALL
        (SELECT 'article',a.titulo,n.slug,a.numero_articulo,n.nombre
         FROM ${schema}.articulos_legales a JOIN ${schema}.normas_legales n ON n.codigo=a.codigo
         WHERE a.estado='publicado' AND n.estado='publicado'
           AND a.contenido_lne->>'esDeclaracion' IS DISTINCT FROM 'true'
           AND (CASE WHEN $3::text IS NOT NULL THEN a.numero_articulo=$3 OR a.numero_articulo LIKE $3||'-%'
                 ELSE ${searchFields("'articulo',a.numero_articulo,a.titulo,n.nombre",'a.contenido')} END)
         ORDER BY ${titleOrder('a.titulo')},a.orden,a.id LIMIT 4)
        UNION ALL
        (SELECT 'summary',coalesce(nullif(p.title,''),p.template_name),p.id::text,NULL,p.course_id
         FROM ${schema}.summary_publications p
         WHERE ${searchFields("'resumen',p.title,p.template_name,replace(p.course_id,'-',' ')",'p.preview_html')}
         ORDER BY ${titleOrder("concat_ws(' ',p.title,p.template_name)")},p.published_at DESC,p.id LIMIT 5)
        UNION ALL
        (SELECT 'news',p.document->>'title',p.slug,NULL,p.document->>'category'
         FROM ${schema}.news_publications p
         WHERE ${searchFields("p.document->>'title',p.document->>'category'","p.document->>'summary',p.document->>'introduction',p.document->>'content'")}
         ORDER BY ${titleOrder("p.document->>'title'")},p.published_at DESC,p.slug LIMIT 4)
        `;
    };
    const titleQuery = queryPublications(false);
    const bodyQuery = queryPublications(true);

    router.get('/', async (req,res) => {
        res.set('Cache-Control', 'no-store');
        if (typeof req.query.q !== 'string' || req.query.q.length > 100) return res.status(400).json({ error:'Escribe una búsqueda de hasta 100 caracteres.' });
        const started=performance.now();
        const query=normalize(req.query.q);
        if (!query || (query.length < 3 && !/^\d+$/.test(query))) return res.json({entries:[]});
        const words=[...new Set(query.split(' '))].slice(0,8);
        const local=localEntries
            .filter(entry=>words.every(word=>normalize(entry.t+' '+(entry.p||'')).includes(word)))
            .sort((a,b)=>Number(normalize(b.t).startsWith(query))-Number(normalize(a.t).startsWith(query)));
        let entries=[], partial=!pool;
        if (pool) try {
            const articleRef=req.query.q.trim().match(/^(?:(?:art(?:ículo|iculo)?\.?\s+)(?:n[.°ºo]+\s*)?)?(\d+(?:[-.]\d+)?(?:-[a-z]+)?)$/i);
            const articleNumber=articleRef ? articleRef[1].toUpperCase() : null;
            const {rows}=await pool.query(req.query.scope === 'full' ? bodyQuery : titleQuery,[words.map(word=>'%'+word+'%'),query,articleNumber]);
            entries=rows.flatMap(row=>{
                const slug=encodeURIComponent(row.slug);
                if (row.kind==='norma') return [{g:'legislation',k:row.kind,t:row.title,r:'/legislacion/'+slug}];
                if (row.kind==='article') return [{g:'legislation',k:row.kind,t:row.title||'Artículo '+row.number,n:row.number,d:row.parent,r:'/legislacion/'+slug+'/articulo/'+encodeURIComponent(row.number)}];
                if (row.kind==='news') return [{g:'news',k:row.kind,t:row.title,p:row.parent,r:'/noticias/'+slug}];
                const course=courseById.get(row.parent);
                return course ? [{g:'materials',k:row.kind,t:row.title,p:course.name,r:course.route+'/resumen/'+slug}] : [];
            });
        } catch (error) {
            partial=true;
            console.warn('[public-search] Solo coincidencias del catálogo local.', error.code || 'query_failed');
        }
        res.set('Server-Timing','site-search;dur='+Math.round(performance.now()-started));
        return res.json({entries:[...entries,...local],partial});
    });
    return router;
};
