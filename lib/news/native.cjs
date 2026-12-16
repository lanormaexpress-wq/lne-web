'use strict';
const express = require('express');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const sharp = require('sharp');
const C = require('../../noticias/content');
const permissions = require('../../admin-permission-catalog');
const schema = 'lne_operational_20261111';
const failure = (status, message) => Object.assign(new Error(message), { status });
const uuid = value => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);

module.exports = function newsRouter({ pool, requireAdmin, authorizeMedia = requireAdmin }) {
    const router = express.Router();
    const webImages = new Map();
    const wrap = task => async (req,res) => {
        try { await task(req,res); }
        catch (error) { res.status(error.status || (error.code === '23505' ? 409 : 502)).json({ error: error.status ? error.message : error.code === '23505' ? 'El slug ya existe.' : 'No se pudo completar la operación de Noticias.' }); }
    };
    function allow(req,key) {
        const user = req.adminUser;
        if (!permissions.allowed({ owner:user.app_metadata.role === 'owner',permissions:user.admin_permissions },key)) throw failure(403,'No tienes permiso para esta operación de Noticias.');
    }
    async function tx(task) {
        const db = await pool.connect();
        try { await db.query('BEGIN'); const result=await task(db); await db.query('COMMIT'); return result; }
        catch(error) { await db.query('ROLLBACK').catch(()=>{}); throw error; }
        finally { db.release(); }
    }
    async function assets(db,doc) {
        const paths = C.paths(doc);
        if (!paths.length) return;
        const {rowCount} = await db.query(`SELECT path FROM ${schema}.news_assets WHERE path=ANY($1::text[]) ORDER BY path FOR KEY SHARE`,[paths]);
        if (rowCount !== paths.length) throw failure(400,'Una imagen todavía no está guardada.');
    }
    async function snapshot(db,row) {
        const { previous_slugs, ...publicDocument } = row.document;
        await db.query(`INSERT INTO ${schema}.news_publications(article_id,slug,document,revision,published_at)
            VALUES($1,$2,$3,$4,$5) ON CONFLICT(article_id) DO UPDATE SET slug=excluded.slug,document=excluded.document,revision=excluded.revision`,
        [row.id,row.slug,publicDocument,row.revision,row.published_at]);
    }
    router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
    async function publicList(query) {
        const page=Math.max(0,Math.min(100000,Math.floor(Number(query.page)||0)));
        const size=Math.max(1,Math.min(50,Math.floor(Number(query.size)||7)));
        const search=String(query.q||'').slice(0,150),category=String(query.category||'');
        const where="($1='' OR document->>'category'=$1) AND ($2='' OR concat_ws(' ',document->>'title',document->>'summary',document->>'introduction') ILIKE '%'||$2||'%')";
        const skipFeatured = query.skipFeatured === '1' && !search && !category ? 1 : 0;
        const publications = `${schema}.news_publications`;
        const { rows:[result] } = await pool.query(`
            SELECT (SELECT count(*) FROM ${publications} WHERE ${where}) AS total,
                COALESCE((SELECT json_agg(entry ORDER BY entry.published_at DESC,entry.article_id DESC)
                    FROM (SELECT * FROM ${publications} WHERE ${where}
                        ORDER BY published_at DESC,article_id DESC LIMIT $3 OFFSET $4) entry), '[]'::json) AS articles
        `,[category,search,size,page*size+skipFeatured]);
        const articles = query.view === 'cards' ? result.articles.map(({ slug, published_at, document:doc }) => ({
            published_at,
            document:{
                version:1, slug, title:doc.title, title_size:doc.title_size, summary:doc.summary,
                content:[], sources:[],
                publication_date:doc.publication_date, cover:doc.cover,
                reading_minutes:doc.reading_minutes || C.estimateReadingMinutes(doc)
            }
        })) : result.articles;
        return {articles,total:Math.max(0,Number(result.total)-skipFeatured),page,size};
    }
    async function publicArticle(slug) {
        const {rows}=await pool.query(`SELECT * FROM ${schema}.news_publications WHERE slug=$1`,[slug]);
        if (rows.length) return rows[0];
        const { rows:[redirected] } = await pool.query(`
            SELECT publication.* FROM ${schema}.news_publications publication
            JOIN ${schema}.news_articles article ON article.id=publication.article_id
            WHERE article.document->'previous_slugs' ? $1`,[slug]);
        if (!redirected) throw failure(404,'Noticia no encontrada.');
        return redirected;
    }
    router.get('/public',wrap(async(req,res)=>{
        if(req.query.navigation==='1') {
            const {rows}=await pool.query(`SELECT slug,document->>'category' AS category FROM ${schema}.news_publications ORDER BY published_at DESC,article_id DESC`);
            return res.json({ latest:rows[0]?.slug || null,categories:[...new Set(rows.map(r=>r.category).filter(Boolean))].sort() });
        }
        res.json(await publicList(req.query));
    }));
    router.get('/public/:slug',wrap(async(req,res)=>{
        res.json(await publicArticle(req.params.slug));
    }));
    router.get('/media/:owner/:file',wrap(async(req,res)=>{
        const path=req.params.owner+'/'+req.params.file;
        if(!C.assetPath(path))throw failure(404,'Imagen no encontrada.');
        const publicMedia = req.baseUrl === '/api/news';
        const share = publicMedia && req.query.share === '1';
        const optimized = publicMedia && (share || req.query.web === '1');
        const cacheKey = share ? 'share:' + path : path;
        const cached = optimized ? webImages.get(cacheKey) : undefined;
        const {rows}=await pool.query(`SELECT a.mime,CASE WHEN $2 THEN NULL ELSE a.content END AS content
            FROM ${schema}.news_assets a WHERE path=$1 AND EXISTS(
                SELECT FROM ${schema}.news_publications p WHERE p.document->'cover'->>'path'=a.path
                    OR p.document->'content' @> jsonb_build_array(jsonb_build_object('type','image','image',jsonb_build_object('path',a.path))))`,
        [path,Boolean(cached)]);
        if (rows.length) {
            let image = rows[0];
            if (optimized) {
                let conversion = cached || webImages.get(cacheKey);
                if (!conversion) {
                    const original = image;
                    const resized = sharp(original.content, { limitInputPixels:20_000_000, animated:!share }).rotate()
                        .resize({ width:share ? 1200 : 1600, height:share ? 630 : 1600, fit:'inside', withoutEnlargement:true });
                    const encoder = share ? resized.flatten({ background:'#fff' }).jpeg({ quality:76 }) : resized.webp({ quality:84 });
                    conversion = encoder.toBuffer()
                        .then(content => share ? { mime:'image/jpeg',content } :
                            content.length < original.content.length && content.length <= 1024*1024 ? { mime:'image/webp',content } : null)
                        .catch(() => null);
                    webImages.set(cacheKey,conversion);
                    if (webImages.size > 24) webImages.delete(webImages.keys().next().value);
                }
                const converted = await conversion;
                if (converted) image = converted;
                else {
                    if (webImages.get(cacheKey) === conversion) webImages.delete(cacheKey);
                    if (!image.content) {
                        // The first query checked publication without retrieving the original bytes.
                        [image] = (await pool.query(`SELECT mime,content FROM ${schema}.news_assets WHERE path=$1`,[path])).rows;
                        if (!image) throw failure(404,'Imagen no encontrada.');
                    }
                }
                res.set('Cache-Control','private, max-age=60, must-revalidate');
            }
            return res.set('X-Content-Type-Options','nosniff').type(image.mime).send(image.content);
        }
        if (share) throw failure(404,'Imagen no encontrada.');
        return authorizeMedia(req,res,()=>wrap(async(req,res)=>{
            allow(req,'news_access');
            const result=await pool.query(`SELECT mime,content FROM ${schema}.news_assets WHERE path=$1`,[path]);
            if(!result.rowCount)throw failure(404,'Imagen no encontrada.');
            res.set('X-Content-Type-Options','nosniff').type(result.rows[0].mime).send(result.rows[0].content);
        })(req,res));
    }));
    router.use('/admin',requireAdmin,(req,_res,next)=>{try{allow(req,'news_access');next();}catch(e){next(e);}});
    router.post('/admin/images',express.raw({type:['image/png','image/jpeg','image/webp'],limit:'5mb'}),wrap(async(req,res)=>{
        allow(req,'news_edit');
        const b=req.body,mime=req.get('content-type')?.split(';')[0];
        const detected=Buffer.isBuffer(b) && (b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':b[0]===255&&b[1]===216?'image/jpeg':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?'image/webp':'');
        if(!detected||mime!==detected)throw failure(400,'Selecciona una imagen PNG, JPEG o WebP válida.');
        const path=req.adminUser.id+'/'+crypto.randomUUID()+'.'+({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[mime]);
        await pool.query(`INSERT INTO ${schema}.news_assets(path,owner_id,mime,content) VALUES($1,$2,$3,$4)`,[path,req.adminUser.id,mime,b]);
        res.status(201).json({path,url:C.media(path)});
    }));
    router.post('/admin/import-docx',express.raw({type:()=>true,limit:'2mb'}),wrap(async(req,res)=>{
        allow(req,'news_create');
        try{res.json({document:require('./import-docx.cjs').importDocx(req.body)});}catch(e){throw failure(400,e.message);}
    }));
    router.get('/admin/stats',wrap(async(_req,res)=>{
        const {rows:[r]}=await pool.query(`SELECT count(*)::int AS total,count(*) FILTER(WHERE state='borrador')::int AS borrador,count(*) FILTER(WHERE state IN ('revision','aprobado'))::int AS revision,(SELECT count(*)::int FROM ${schema}.news_publications) AS publicado FROM ${schema}.news_articles`);
        res.json(r);
    }));
    router.get('/admin/articles',wrap(async(req,res)=>{
        const page=Math.max(0,Math.floor(Number(req.query.page)||0));
        const state=String(req.query.state||''),search=String(req.query.q||'').slice(0,150);
        const filter="($1='' OR ($1='activas' AND EXISTS(SELECT FROM "+schema+".news_publications p WHERE p.article_id=a.id)) OR a.state=$1 OR ($1='revision' AND a.state='aprobado')) AND ($2='' OR concat_ws(' ',a.document->>'title',a.document->>'category') ILIKE '%'||$2||'%')";
        const {rows}=await pool.query(`SELECT a.* FROM ${schema}.news_articles a WHERE ${filter} ORDER BY a.updated_at DESC,a.id DESC LIMIT 20 OFFSET $3`,[state,search,page*20]);
        const count=await pool.query(`SELECT count(*) FROM ${schema}.news_articles a WHERE ${filter}`,[state,search]);
        res.json({articles:rows,total:Number(count.rows[0].count),page});
    }));
    router.get('/admin/articles/:id',wrap(async(req,res)=>{
        if(!uuid(req.params.id))throw failure(400,'Noticia inválida.');
        const {rows}=await pool.query(`SELECT * FROM ${schema}.news_articles WHERE id=$1`,[req.params.id]);
        if(!rows.length)throw failure(404,'Noticia no encontrada.');
        res.json(rows[0]);
    }));
    const statePermissions = {
        borrador:'news_edit', revision:'news_submit', publicado:'news_publish',
        despublicado:'news_publish', archivado:'news_approve', papelera:'news_approve'
    };
    function validate(input, publishing) {
        try { return C.validate(input,publishing); }
        catch (error) { throw failure(400,error.message); }
    }
    function owned(req,row) {
        return req.adminUser.app_metadata.role === 'owner' || row.author_id === req.adminUser.id;
    }
    async function findLocked(db,id) {
        if(!uuid(id)) throw failure(400,'Noticia inválida.');
        const {rows:[row]} = await db.query(`SELECT * FROM ${schema}.news_articles WHERE id=$1 FOR UPDATE`,[id]);
        if(!row) throw failure(404,'Noticia no encontrada.');
        return row;
    }
    async function save(req,res) {
        const id = req.params.id;
        const body = req.body || {};
        const next = body.state ?? (body.updatePublished === true ? 'publicado' : undefined);
        const hasDocument = Object.hasOwn(body,'document');
        if (next !== undefined && !Object.hasOwn(statePermissions,next)) throw failure(400,'Transición inválida.');
        if (!hasDocument && (!id || next === undefined)) throw failure(400,'Faltan los datos de Noticias.');
        if (!id) allow(req,'news_create');
        else if (hasDocument) allow(req,'news_edit');
        if (next && (next !== 'borrador' || id)) allow(req,statePermissions[next]);
        if (!id && next && !['borrador','revision','publicado'].includes(next)) throw failure(400,'Estado inicial inválido.');
        const row = await tx(async db => {
            const old = id ? await findLocked(db,id) : null;
            if (old && old.revision !== body.revision) throw failure(409,'La noticia cambió. Vuelve a abrirla.');
            const state = next || (['revision','aprobado'].includes(old?.state) ? 'revision' : 'borrador');
            if (old) {
                if (hasDocument && ['archivado','papelera'].includes(old.state)) throw failure(409,'Restaura la noticia antes de editarla.');
                if (next && state !== old.state && !C.transitions[old.state]?.includes(state)) throw failure(409,'La transición editorial no está disponible.');
                if (!owned(req,old) && (hasDocument || (state !== 'publicado' && state !== 'despublicado') || old.state === 'borrador')) {
                    allow(req,'news_approve');
                }
            }
            const doc = validate(hasDocument ? body.document : old.document,state === 'publicado');
            const changingSlug = old && old.slug !== doc.slug;
            const history = new Set(old?.document.previous_slugs || []);
            if (changingSlug && old.published_at) {
                if (state !== 'publicado') throw failure(400,'Usa Publicar cambios para cambiar el enlace público.');
                history.add(old.slug);
                history.delete(doc.slug);
            }
            if (history.size) doc.previous_slugs = [...history];
            if (!old || changingSlug) {
                if (doc.slug === 'preview') throw failure(400,'La URL «preview» está reservada.');
                await db.query("SELECT pg_advisory_xact_lock(hashtext('lne-news-slug'),hashtext($1))",[doc.slug]);
                const { rowCount } = await db.query(`
                    SELECT 1 FROM ${schema}.news_articles
                    WHERE id IS DISTINCT FROM $2::uuid
                        AND (slug=$1 OR document->'previous_slugs' ? $1)
                    LIMIT 1`,[doc.slug,id || null]);
                if (rowCount) throw failure(409,'Ese enlace ya pertenece a otra noticia.');
            }
            if (old && old.state === state && isDeepStrictEqual(old.document,doc)) return old;
            await assets(db,doc);
            const result = old
                ? await db.query(`UPDATE ${schema}.news_articles SET document=$2,slug=$3,state=$4,revision=revision+1,
                    updated_at=now(),published_at=CASE WHEN $4='publicado' THEN coalesce(published_at,now()) ELSE published_at END
                    WHERE id=$1 RETURNING *`,[id,doc,doc.slug,state])
                : await db.query(`INSERT INTO ${schema}.news_articles(document,slug,author_id,state,published_at)
                    VALUES($1,$2,$3,$4,CASE WHEN $4='publicado' THEN now() END) RETURNING *`,[doc,doc.slug,req.adminUser.id,state]);
            const [updated] = result.rows;
            if (state === 'publicado') await snapshot(db,updated);
            if (['despublicado','archivado','papelera'].includes(state)) await db.query(`DELETE FROM ${schema}.news_publications WHERE article_id=$1`,[updated.id]);
            return updated;
        });
        res.status(id?200:201).json(row);
    }
    router.post('/admin/articles',wrap(save));
    router.patch('/admin/articles/:id',wrap(save));
    router.post('/admin/articles/:id/state',wrap(save));
    router.delete('/admin/articles/:id',wrap(async(req,res)=>{
        if (req.adminUser.app_metadata.role !== 'owner') throw failure(403,'Solo OWNER puede eliminar definitivamente.');
        await tx(async db => {
            const row = await findLocked(db,req.params.id);
            if (row.state !== 'papelera') throw failure(409,'Mueve la noticia a la papelera antes de eliminarla.');
            const paths = C.paths(row.document);
            if (paths.length) await db.query(`SELECT path FROM ${schema}.news_assets WHERE path=ANY($1::text[]) ORDER BY path FOR UPDATE`,[paths]);
            await db.query(`DELETE FROM ${schema}.news_articles WHERE id=$1`,[row.id]);
            if (paths.length) {
                const referenced = table => `EXISTS (SELECT 1 FROM ${schema}.${table}
                    WHERE document->'cover'->>'path'=asset.path OR jsonb_path_query_array(document,'$.content[*].image.path') ? asset.path)`;
                await db.query(`DELETE FROM ${schema}.news_assets asset WHERE path=ANY($1::text[])
                    AND NOT ${referenced('news_articles')} AND NOT ${referenced('news_publications')}`,[paths]);
            }
        });
        res.json({ok:true,id:req.params.id});
    }));
    router.use((e,_req,res,_next)=>res.status(e.status||500).json({error:e.status?e.message:'No se pudo completar la solicitud.'}));
    return { router, publicList, publicArticle };
};
