'use strict';
const express = require('express');
const { randomUUID } = require('node:crypto');
const C = require('../../noticias/content');
const { allowed, isOwner, requirePermission } = require('../summary-permissions');
const { importDocx } = require('./import-docx.cjs');
const { NewsError } = require('./service.cjs');
const schema = 'lne_operational_20261111';
const articles = schema + '.news_articles';
const publications = schema + '.news_publications';
const assets = schema + '.news_assets';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const editorialPermissions = { borrador:'news_edit', revision:'news_submit', aprobado:'news_approve',
    publicado:'news_publish', despublicado:'news_edit', archivado:'news_approve', papelera:'news_approve' };
const fail = (code, message) => new NewsError(code, message);

function documentValue(input, publishing = false) {
    try { return C.validate(input, publishing); }
    catch (error) { throw fail(400, error.message); }
}
function pagination(value, fallback, max) {
    const n = value === undefined ? fallback : Number(value);
    if (!Number.isSafeInteger(n) || n < 0 || n > max) throw fail(400, 'Paginación inválida.');
    return n;
}
function imageType(bytes) {
    if (bytes.length >= 24 && bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) return 'image/png';
    if (bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
    if (bytes.length >= 16 && bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP') return 'image/webp';
    return null;
}

module.exports = function dublyobaseNews({ pool, requireAdmin, authorizePage }) {
    const router = express.Router();
    const privateMedia = express.Router();
    const guarded = fn => (req,res,next) => Promise.resolve().then(() => fn(req,res)).catch(next);
    const permission = (req,key) => {
        if (!allowed(req.adminUser,key)) throw fail(403,'No tienes permiso para esta operación de Noticias.');
    };
    async function transaction(fn) {
        const db = await pool.connect();
        try {
            await db.query('BEGIN');
            const result = await fn(db);
            await db.query('COMMIT');
            return result;
        } catch (error) {
            await db.query('ROLLBACK').catch(() => {});
            throw error;
        } finally { db.release(); }
    }
    async function rowFor(db,id,lock = false) {
        if (!uuid.test(id)) throw fail(404,'Noticia no encontrada.');
        const {rows} = await db.query(`SELECT * FROM ${articles} WHERE id=$1${lock ? ' FOR UPDATE' : ''}`,[id]);
        if (!rows.length) throw fail(404,'Noticia no encontrada.');
        return rows[0];
    }
    async function imagePaths(db,doc) {
        const paths = C.paths(doc);
        const {rowCount} = await db.query(`SELECT path FROM ${assets} WHERE path=ANY($1::text[])`,[paths]);
        if (rowCount !== paths.length) throw fail(400,'El artículo referencia una imagen que no existe.');
        return paths;
    }
    function errors(error,_req,res,_next) {
        if (error.code === '23505') return res.status(409).json({error:'La dirección de la noticia ya existe.'});
        if (error instanceof NewsError) return res.status(error.status).json({error:error.message});
        if (error.status === 413) return res.status(413).json({error:'El archivo supera el tamaño permitido.'});
        console.error('[noticias]', error.code || error.name);
        return res.status(503).json({error:'El servicio de Noticias no está disponible.'});
    }
    router.use((_req,res,next) => { res.set('Cache-Control','no-store'); next(); });
    router.get('/public',guarded(async (req,res) => {
        if (req.query.navigation === '1') {
            const {rows:[data]} = await pool.query(`SELECT
                (SELECT slug FROM ${publications} ORDER BY published_at DESC,article_id DESC LIMIT 1) AS latest,
                ARRAY(SELECT DISTINCT document->>'category' FROM ${publications} ORDER BY 1) AS categories`);
            return res.json(data);
        }
        const page = pagination(req.query.page,0,100000);
        const size = Math.max(1,pagination(req.query.size,7,50));
        const search = String(req.query.q || '').trim().slice(0,150).replace(/[%_\\]/g,'');
        const category = String(req.query.category || '').slice(0,100);
        const where = "($1='' OR concat_ws(' ',document->>'title',document->>'summary',document->>'category',document->>'introduction') ILIKE '%'||$1||'%') AND ($2='' OR document->>'category'=$2)";
        const {rows:[result]} = await pool.query(`WITH matches AS (
            SELECT article_id, slug, document, published_at, revision FROM ${publications} WHERE ${where}
        ), edition AS (SELECT * FROM matches ORDER BY published_at DESC, article_id DESC LIMIT $3 OFFSET $4)
        SELECT (SELECT count(*)::int FROM matches) AS total,
               (SELECT coalesce(json_agg(edition ORDER BY published_at DESC,article_id DESC),'[]') FROM edition) AS articles`,
        [search,category,size,page * size]);
        res.json({...result,page,size});
    }));
    router.get('/public/:slug',guarded(async (req,res) => {
        const {rows:[row]} = await pool.query(`SELECT article_id,slug,document,published_at,revision FROM ${publications} WHERE slug=$1`,[req.params.slug]);
        if (!row) throw fail(404,'Noticia no encontrada.');
        res.json(row);
    }));
    const media = publiclyVisible => guarded(async (req,res) => {
        const key = C.assetPath(req.params.owner + '/' + req.params.file);
        if (!key) throw fail(404,'Imagen no encontrada.');
        const filter = publiclyVisible ? `AND EXISTS (SELECT 1 FROM ${publications} WHERE asset_paths @> ARRAY[$1]::text[])` : '';
        const {rows:[file]} = await pool.query(`SELECT mime,content FROM ${assets} WHERE path=$1 ${filter}`,[key]);
        if (!file) throw fail(404,'Imagen no encontrada.');
        res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).type(file.mime).send(Buffer.from(file.content));
    });
    router.get('/media/:owner/:file',media(true));
    privateMedia.get('/:owner/:file', authorizePage, requirePermission('news_access'), media(false));
    privateMedia.use(errors);

    router.use('/admin',requireAdmin,requirePermission('news_access'));
    router.get('/admin/stats',guarded(async (_req,res) => {
        const {rows:[stats]} = await pool.query(`SELECT count(*)::int AS total,
            count(*) FILTER (WHERE state='borrador')::int AS borrador,
            count(*) FILTER (WHERE state='revision')::int AS revision,
            (SELECT count(*)::int FROM ${publications}) AS publicado FROM ${articles}`);
        res.json(stats);
    }));
    router.get('/admin/articles',guarded(async (req,res) => {
        const page = pagination(req.query.page,0,100000);
        const state = String(req.query.state || '');
        if (state && state !== 'activas' && !C.states.includes(state)) throw fail(400,'Estado inválido.');
        const search = String(req.query.q || '').trim().slice(0,150).replace(/[%_\\]/g,'');
        const {rows:[result]} = await pool.query(`WITH matches AS (
            SELECT id,document,state,revision,created_at,updated_at,published_at FROM ${articles} a WHERE
            ($1='' OR concat_ws(' ',document->>'title',document->>'category') ILIKE '%'||$1||'%')
            AND ($2='' OR state=$2 OR ($2='activas' AND EXISTS (SELECT 1 FROM ${publications} WHERE article_id=a.id)))
        ), edition AS (SELECT * FROM matches ORDER BY updated_at DESC,id DESC LIMIT 20 OFFSET $3)
        SELECT (SELECT count(*)::int FROM matches) AS total,
               (SELECT coalesce(json_agg(edition ORDER BY updated_at DESC,id DESC),'[]') FROM edition) AS articles`,
        [search,state,page * 20]);
        res.json({...result,page});
    }));
    router.get('/admin/articles/:id',guarded(async (req,res) => res.json(await rowFor(pool,req.params.id))));
    router.post('/admin/articles',requirePermission('news_create'),guarded(async (req,res) => {
        const doc = documentValue(req.body?.document);
        await imagePaths(pool,doc);
        const {rows:[row]} = await pool.query(`INSERT INTO ${articles} (id,author_id,slug,document,history)
            VALUES ($1,$2,$3,$4,jsonb_build_array(jsonb_build_object('revision',1,'state','borrador','at',now(),'action','Borrador creado')))
            RETURNING *`,[randomUUID(),req.adminUser.id,doc.slug,doc]);
        res.status(201).json(row);
    }));
    async function update(db,current,{ doc = current.document, state, action, publish = false }) {
        const {rows:[row]} = await db.query(`UPDATE ${articles}
            SET slug=$2,document=$3,state=$4,revision=revision+1,updated_at=now(),
            published_at=CASE WHEN $5 THEN coalesce(published_at,now()) ELSE published_at END,
            history=(SELECT coalesce(jsonb_agg(event ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(
                history || jsonb_build_array(jsonb_build_object('revision',revision+1,'state',$4::text,'at',now(),'action',$6::text))
            ) WITH ORDINALITY AS items(event,ord) WHERE ord > jsonb_array_length(history)-99)
            WHERE id=$1 RETURNING *`,[current.id,doc.slug,doc,state,publish,action]);
        if (publish) {
            const paths = await imagePaths(db,doc);
            await db.query(`INSERT INTO ${publications} (article_id,slug,document,revision,published_at,asset_paths)
                VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (article_id) DO UPDATE
                SET slug=excluded.slug,document=excluded.document,revision=excluded.revision,asset_paths=excluded.asset_paths`,
            [row.id,row.slug,row.document,row.revision,row.published_at,paths]);
        } else if (['despublicado','archivado','papelera'].includes(state)) {
            await db.query(`DELETE FROM ${publications} WHERE article_id=$1`,[row.id]);
        }
        return row;
    }
    router.patch('/admin/articles/:id',requirePermission('news_edit'),guarded(async (req,res) => {
        const doc = documentValue(req.body?.document);
        const row = await transaction(async db => {
            const current = await rowFor(db,req.params.id,true);
            if (current.revision !== req.body.revision) throw fail(409,'La noticia cambió. Vuelve a abrirla.');
            if (['archivado','papelera'].includes(current.state)) throw fail(409,'Restaura la noticia antes de editarla.');
            if (current.published_at && current.slug !== doc.slug) throw fail(400,'La dirección de una noticia publicada es permanente.');
            if (current.author_id !== req.adminUser.id && !allowed(req.adminUser,'news_approve')) throw fail(403,'Solo puedes editar tus noticias.');
            await imagePaths(db,doc);
            const publish = req.body.updatePublished === true;
            if (publish) {
                permission(req,'news_publish');
                if (current.state !== 'publicado') throw fail(409,'La noticia requiere aprobación antes de publicarse.');
                documentValue(doc,true);
            }
            return update(db,current,{doc,state:publish ? 'publicado' : 'borrador',action:publish ? 'Publicación actualizada' : 'Edición guardada',publish});
        });
        res.json(row);
    }));
    router.post('/admin/articles/:id/state',guarded(async (req,res) => {
        const state = req.body?.state;
        if (!Object.hasOwn(editorialPermissions,state)) throw fail(400,'Transición inválida.');
        permission(req,editorialPermissions[state]);
        const row = await transaction(async db => {
            const current = await rowFor(db,req.params.id,true);
            if (current.revision !== req.body?.revision) throw fail(409,'La noticia cambió. Vuelve a abrirla.');
            if (!C.transitions[current.state]?.includes(state)) throw fail(409,'La transición editorial no está disponible.');
            if (['revision','borrador','despublicado'].includes(state) && current.author_id !== req.adminUser.id && !allowed(req.adminUser,'news_approve')) {
                throw fail(403,'Solo puedes gestionar tus noticias.');
            }
            if (state === 'publicado' || state === 'aprobado') {
                documentValue(current.document,true);
                if (state === 'aprobado') await imagePaths(db,current.document);
            }
            return update(db,current,{state,action:'Cambio de estado',publish:state === 'publicado'});
        });
        res.json(row);
    }));
    router.delete('/admin/articles/:id',guarded(async (req,res) => {
        if (!isOwner(req.adminUser)) throw fail(403,'Solo el propietario puede eliminar definitivamente.');
        const deleted = await pool.query(`DELETE FROM ${articles} WHERE id=$1 AND state='papelera' RETURNING id`,[uuid.test(req.params.id) ? req.params.id : null]);
        if (!deleted.rowCount) throw fail(409,'Mueve la noticia a Papelera antes de eliminarla.');
        res.json({ok:true,id:deleted.rows[0].id});
    }));
    router.post('/admin/images',express.raw({type:['image/png','image/jpeg','image/webp'],limit:'5mb'}),guarded(async (req,res) => {
        if (!allowed(req.adminUser,'news_create') && !allowed(req.adminUser,'news_edit')) throw fail(403,'No tienes permiso para cargar imágenes.');
        const mime = Buffer.isBuffer(req.body) && imageType(req.body);
        if (!mime || !req.is(mime)) throw fail(415,'La imagen debe ser PNG, JPEG o WebP.');
        const key = req.adminUser.id + '/' + randomUUID() + '.' + ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[mime];
        await pool.query(`INSERT INTO ${assets} (path,owner_id,mime,content) VALUES ($1,$2,$3,$4)`,[key,req.adminUser.id,mime,req.body]);
        res.status(201).json({path:key});
    }));
    router.post('/admin/import-docx',requirePermission('news_create'),express.raw({type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',limit:'2mb'}),guarded((req,res) => {
        if (!Buffer.isBuffer(req.body)) throw fail(415,'Selecciona un archivo Word (.docx).');
        try { res.json({document:importDocx(req.body)}); }
        catch (error) { throw fail(400,error.code ? 'No se pudo leer el documento Word.' : error.message); }
    }));
    router.use(errors);
    return { router, privateMedia };
};
