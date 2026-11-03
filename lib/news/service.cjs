'use strict';
const { assertLocal } = require('./config.cjs');
const content = require('../../noticias/content');
const catalog = require('../../admin-permission-catalog');
const { randomUUID } = require('node:crypto');
class NewsError extends Error { constructor(status, message) { super(message); this.status = status; } }
function createService(config, fetchImpl = fetch) {
    assertLocal(config);
    async function request(route, { token, method = 'GET', body, raw = false, mime, headers = {} } = {}) {
        if (!config.key) throw new NewsError(503, 'Supabase local no está configurado. Ejecuta npm run news:setup después de instalar Docker y la CLI de Supabase.');
        let response;
        try {
            response = await fetchImpl(config.url + route, { method, redirect:'error', signal:AbortSignal.timeout(10000), headers:{ apikey:config.key, Authorization:`Bearer ${token || config.key}`, ...(body !== undefined ? { 'Content-Type':mime || 'application/json' } : {}), ...headers }, ...(body === undefined ? {} : { body:raw ? body : JSON.stringify(body) }) });
        } catch (_) { throw new NewsError(503, config.demonstration ? 'No se pudieron guardar o recuperar los datos locales de demostración. Comprueba el espacio en disco y los permisos de la carpeta .news-demo.' : 'No se pudo conectar con Supabase local. Comprueba que esté iniciado.'); }
        if (!response.ok) {
            let detail = {}; try { detail = await response.json(); } catch (_) {}
            const status = response.status === 401 ? 401 : response.status === 403 || detail.code === '42501' ? 403 : detail.code === '23505' ? 409 : response.status >= 500 ? 503 : 400;
            throw new NewsError(status, status === 409 ? 'El slug ya existe o el artículo cambió. Actualiza la bandeja.' : status === 401 ? 'La sesión caducó. Vuelve a ingresar.' : status === 403 ? 'No tienes permiso para esta operación.' : route.startsWith('/auth/') ? 'No se pudo iniciar o renovar la sesión local.' : config.demonstration ? 'La demostración rechazó la operación. Revisa los campos y el estado editorial.' : 'Supabase local rechazó la operación. Revisa la migración, los campos y el estado editorial.');
        }
        return response;
    }
    const json = async (route, options) => (await request(route, options)).json();
    async function identity(token) {
        if (!token) throw new NewsError(401, 'Inicia sesión en el administrador.');
        const user = await json('/auth/v1/user', { token });
        if (!['owner', 'editor'].includes(user.app_metadata?.role)) throw new NewsError(403, 'La cuenta no tiene rol administrativo.');
        let access = { owner:user.app_metadata.role === 'owner', permissions:{}, profile:'owner' };
        if (!access.owner) {
            const rows = await json(`/rest/v1/admin_user_permissions?user_id=eq.${encodeURIComponent(user.id)}&select=profile,permissions`, { token });
            access = { owner:false, permissions:rows[0]?.permissions || {}, profile:rows[0]?.profile || 'custom' };
        }
        return { user, access, token };
    }
    function allow(identity, key) { if (!catalog.allowed(identity.access, key)) throw new NewsError(403, 'No tienes permiso para esta operación de Noticias.'); }
    function uuid(value) { if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) throw new NewsError(400, 'Identificador inválido.'); return value; }
    async function listPublic(page = 0, size = 7, search = '', category = '') {
        let route = `/rest/v1/news_publications?select=article_id,slug,document,published_at,revision&order=published_at.desc,article_id.desc&limit=${size}&offset=${page * size}`;
        if (category) route += '&category=eq.' + encodeURIComponent(category);
        if (search) route += '&title=ilike.' + encodeURIComponent(`*${search.replace(/[%*_,()]/g, '').slice(0, 150)}*`);
        const response = await request(route, { headers:{ Prefer:'count=exact' } });
        return { articles:await response.json(), total:Number(response.headers.get('content-range')?.split('/')[1]) || 0, page, size };
    }
    async function publicDetail(slug) {
        if (!/^[a-z0-9-]{1,140}$/.test(slug)) throw new NewsError(404, 'Noticia no encontrada.');
        const rows = await json(`/rest/v1/news_publications?slug=eq.${encodeURIComponent(slug)}&select=article_id,slug,document,published_at,revision&limit=1`);
        if (!rows.length) throw new NewsError(404, 'Noticia no encontrada.'); return rows[0];
    }
    async function listAdmin(who, page = 0, search = '', state = '') {
        allow(who, 'news_access');
        let route = `/rest/v1/news_articles?select=*&order=updated_at.desc,id.desc&limit=20&offset=${page * 20}`;
        if (search) route += '&title=ilike.' + encodeURIComponent(`*${search.replace(/[%*_,()]/g, '').slice(0, 150)}*`);
        if (state) { if (!content.states.includes(state)) throw new NewsError(400, 'Estado inválido.'); route += '&state=eq.' + state; }
        const response = await request(route, { token:who.token, headers:{ Prefer:'count=exact' } });
        return { articles:await response.json(), total:Number(response.headers.get('content-range')?.split('/')[1]) || 0, page };
    }
    async function get(who, id) {
        allow(who, 'news_access');
        const rows = await json(`/rest/v1/news_articles?id=eq.${uuid(id)}&select=*`, { token:who.token });
        if (!rows.length) throw new NewsError(404, 'Artículo no encontrado.'); return rows[0];
    }
    async function checkAssets(who, doc) {
        for (const asset of content.paths(doc)) {
            const rows = await json(`/rest/v1/news_assets?path=eq.${encodeURIComponent(asset)}&select=path`, { token:who.token });
            if (!rows.length) throw new NewsError(400, 'Una imagen no existe en el Storage de desarrollo.');
            await request(`/storage/v1/object/authenticated/news-images/${asset}`, { token:who.token, method:'HEAD' });
        }
    }
    async function save(who, id, input) {
        allow(who, id ? 'news_edit' : 'news_create');
        let doc; try { doc = content.validate(input.document); } catch (error) { throw new NewsError(400, error.message); }
        await checkAssets(who, doc);
        if (!id) {
            const rows = await json('/rest/v1/news_articles', { token:who.token, method:'POST', body:{ document:doc, author_id:who.user.id, state:'borrador' }, headers:{ Prefer:'return=representation' } }); return rows[0];
        }
        const current = await get(who, id);
        if (!who.access.owner && current.author_id !== who.user.id && !catalog.allowed(who.access, 'news_approve')) throw new NewsError(403, 'Solo puedes editar tus noticias.');
        if (!Number.isInteger(input.revision) || current.revision !== input.revision) throw new NewsError(409, 'Otra sesión modificó la noticia. Vuelve a abrirla antes de guardar.');
        if (current.published_at && current.slug !== doc.slug) throw new NewsError(400, 'El slug de una noticia publicada es permanente.');
        const rows = await json(`/rest/v1/news_articles?id=eq.${uuid(id)}&revision=eq.${input.revision}`, { token:who.token, method:'PATCH', body:{ document:doc, state:'borrador' }, headers:{ Prefer:'return=representation' } });
        if (!rows.length) throw new NewsError(409, 'El artículo cambió. Vuelve a abrirlo.'); return rows[0];
    }
    async function transition(who, id, input) {
        const next = input.state;
        const permission = {
            borrador:'news_edit',
            revision:'news_submit',
            aprobado:'news_approve',
            publicado:'news_publish',
            archivado:'news_approve',
            papelera:'news_approve'
        }[next];
        if (!permission) throw new NewsError(400, 'Transición inválida.'); allow(who, permission);
        const current = await get(who, id);
        if (current.revision !== input.revision) throw new NewsError(409, 'El artículo cambió. Vuelve a abrirlo.');
        const valid = {
            borrador:['revision', 'archivado', 'papelera'],
            revision:['borrador', 'aprobado', 'archivado', 'papelera'],
            aprobado:['borrador', 'publicado', 'archivado', 'papelera'],
            publicado:['borrador', 'archivado', 'papelera'],
            archivado:['borrador', 'papelera'],
            papelera:['borrador']
        };
        if (!valid[current.state]?.includes(next)) throw new NewsError(400, 'La noticia debe pasar por borrador, revisión y aprobación antes de publicarse.');
        if (next === 'aprobado' || next === 'publicado') { try { content.validate(current.document, true); } catch (error) { throw new NewsError(400, error.message); } await checkAssets(who, current.document); }
        if (['borrador', 'archivado', 'papelera'].includes(next) && current.state === 'publicado') {
            try { await request(`/rest/v1/news_publications?article_id=eq.${uuid(id)}`, { token:who.token, method:'DELETE' }); } catch (_) {}
        }
        const rows = await json(`/rest/v1/news_articles?id=eq.${uuid(id)}&revision=eq.${input.revision}`, { token:who.token, method:'PATCH', body:{ state:next }, headers:{ Prefer:'return=representation' } });
        if (!rows.length) throw new NewsError(409, 'La noticia cambió. Vuelve a abrirla.'); return rows[0];
    }
    async function remove(who, id) {
        if (!who.access.owner) throw new NewsError(403, 'Solo el usuario OWNER puede eliminar definitivamente una noticia.');
        await get(who, id);
        try { await request(`/rest/v1/news_publications?article_id=eq.${uuid(id)}`, { token:who.token, method:'DELETE' }); } catch (_) {}
        await request(`/rest/v1/news_articles?id=eq.${uuid(id)}`, { token:who.token, method:'DELETE' });
        return { ok:true, id };
    }
    async function upload(who, bytes, mime) {
        allow(who, 'news_access'); allow(who, 'news_edit');
        const detected = bytes.length > 24 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && bytes.toString('ascii',12,16) === 'IHDR' ? 'image/png' : bytes.length > 100 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg' : bytes.length > 24 && bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP' ? 'image/webp' : '';
        if (!detected || detected !== mime || bytes.length > 5 * 1024 * 1024) throw new NewsError(400, 'Sube una imagen PNG, JPEG o WebP válida, de hasta 5 MB.');
        const path = `${who.user.id}/${randomUUID()}.${{ 'image/png':'png', 'image/jpeg':'jpg', 'image/webp':'webp' }[mime]}`;
        await request(`/storage/v1/object/news-images/${path}`, { token:who.token, method:'POST', body:bytes, raw:true, mime, headers:{ 'x-upsert':'false' } });
        try { await request('/rest/v1/news_assets', { token:who.token, method:'POST', body:{ path, owner_id:who.user.id, mime, size:bytes.length } }); }
        catch (error) { try { await request('/storage/v1/object/news-images', { token:who.token, method:'DELETE', body:{ prefixes:[path] } }); } catch (_) {} throw error; }
        return { path, url:content.media(path) };
    }
    return { request, json, identity, allow, listPublic, publicDetail, listAdmin, get, save, transition, upload, remove };
}
module.exports = { createService, NewsError };
