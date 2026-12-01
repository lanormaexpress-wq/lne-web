'use strict';
const { createService, NewsError } = require('./service.cjs');
const { loadConfig } = require('./config.cjs');
const { createHash } = require('node:crypto');
function createNewsApi(root, options = {}) {
    const config = options.config || loadConfig(root), service = createService(config, options.fetchImpl);
    const attempts = new Map();
    const accessCookie = options.demo ? 'news_demo_access' : 'news_access';
    const refreshCookie = options.demo ? 'news_demo_refresh' : 'news_refresh';
    const json = (res, status, data) => { res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
    const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map(pair => { const i = pair.indexOf('='); return [pair.slice(0, i).trim(), pair.slice(i + 1)]; }));
    function setSession(res, data) {
        res.setHeader('Set-Cookie', [`${accessCookie}=${data?.access_token || ''}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${data ? 3600 : 0}`, `${refreshCookie}=${data?.refresh_token || ''}; HttpOnly; SameSite=Strict; Path=/api/news/auth; Max-Age=${data ? 604800 : 0}`]);
    }
    async function read(req, limit = 350000, raw = false) {
        const parts = []; let size = 0;
        for await (const chunk of req) { size += chunk.length; if (size > limit) throw new NewsError(413, 'El archivo o documento supera el tamaño permitido.'); parts.push(chunk); }
        const bytes = Buffer.concat(parts);
        if (raw) return bytes;
        try { return JSON.parse(bytes.toString('utf8') || '{}'); } catch (_) { throw new NewsError(400, 'JSON inválido.'); }
    }
    const tokenOf = req => /^Bearer [^\s]+$/.test(req.headers.authorization || '') ? req.headers.authorization.slice(7) : cookies(req)[accessCookie];
    function csrf(req) {
        // No CORS. Explicit same-origin requirement also protects login/refresh/logout.
        if (req.headers.origin !== `http://${req.headers.host}` || !/^(?:127\.0\.0\.1|localhost):\d+$/.test(req.headers.host || '')) throw new NewsError(403, 'Origen no autorizado.');
    }
    return async function handle(req, res, pathname) {
        if (!pathname.startsWith('/api/news/') && pathname !== '/api/config/supabase' && pathname !== '/admin/resumenes/session') return false;
        try {
            if (!['GET','HEAD'].includes(req.method)) csrf(req);
            const url = new URL(req.url, 'http://localhost');
            if (pathname === '/api/config/supabase') { json(res, 200, { url:'/api/news/auth', publishableKey:'local-proxy', newsLocal:true, demonstration:Boolean(options.demo) }); return true; }
            if (pathname === '/api/news/demo/access' && req.method === 'GET' && options.demo) {
                json(res, 200, { email:options.demo.email, password:options.demo.password }); return true;
            }
            if (pathname === '/api/news/health') {
                try { await service.listPublic(); json(res, 200, { ready:true, environment:options.demo ? 'MODO DEMOSTRACIÓN — SIN PUBLICACIÓN REAL' : 'Supabase local', demonstration:Boolean(options.demo) }); }
                catch (error) { json(res, 503, { ready:false, error:error.message, environment:'Supabase local requerido' }); }
                return true;
            }
            if (pathname === '/api/news/auth/login' && req.method === 'POST') {
                const key = req.socket.remoteAddress, now = Date.now(), previous = attempts.get(key);
                const entry = previous && now - previous.start < 60000 ? previous : { start:now, count:0 }; attempts.set(key, entry);
                if (++entry.count > 10) throw new NewsError(429, 'Demasiados intentos. Espera un minuto.');
                const body = await read(req, 5000);
                if (typeof body.email !== 'string' || typeof body.password !== 'string' || body.email.length > 254 || body.password.length > 256) throw new NewsError(400, 'Credenciales inválidas.');
                const result = await service.json('/auth/v1/token?grant_type=password', { method:'POST', body:{ email:body.email, password:body.password } });
                await service.identity(result.access_token);
                setSession(res, result); json(res, 200, { access_token:result.access_token, user:result.user, expires_at:result.expires_at }); return true;
            }
            if (pathname === '/api/news/auth/session' && req.method === 'POST') {
                const cookie = cookies(req);
                if (!cookie[accessCookie] && !cookie[refreshCookie]) { json(res, 200, { session:null }); return true; }
                let who;
                try { who = await service.identity(cookie[accessCookie]); }
                catch (error) {
                    if (error.status !== 401 || !cookie[refreshCookie]) throw error;
                    const refreshed = await service.json('/auth/v1/token?grant_type=refresh_token', { method:'POST', body:{ refresh_token:cookie[refreshCookie] } });
                    who = await service.identity(refreshed.access_token); setSession(res, refreshed);
                }
                json(res, 200, { session:{ access_token:who.token, user:who.user } }); return true;
            }
            if (pathname === '/api/news/auth/logout' && req.method === 'POST') {
                if (tokenOf(req)) { try { await service.request('/auth/v1/logout', { method:'POST', token:tokenOf(req) }); } catch (_) {} }
                setSession(res, null); json(res, 200, { ok:true }); return true;
            }
            if (pathname === '/admin/resumenes/session') {
                if (req.method === 'DELETE') { json(res, 200, { ok:true }); return true; }
                if (req.method !== 'POST') throw new NewsError(405, 'Método no permitido.');
                const who = await service.identity(tokenOf(req)); service.allow(who, 'news_access');
                json(res, 200, { access:who.access, documentSession:{ userId:who.user.id, sessionId:createHash('sha256').update(who.token).digest('hex').slice(0,32) } }); return true;
            }
            if (pathname === '/api/news/public' && ['GET','HEAD'].includes(req.method)) {
                if (url.searchParams.get('navigation') === '1') { json(res, 200, await service.navigation()); return true; }
                const page = Number(url.searchParams.get('page') || url.searchParams.get('pagina') || 0);
                if (!Number.isInteger(page) || page < 0 || page > 100000) throw new NewsError(400, 'Página inválida.');
                const size = Math.min(Math.max(Number(url.searchParams.get('size') || url.searchParams.get('limit') || 7), 1), 50);
                const search = url.searchParams.get('q') || '';
                const category = url.searchParams.get('category') || url.searchParams.get('categoria') || '';
                json(res, 200, await service.listPublic(page, size, search, category)); return true;
            }
            if (pathname.startsWith('/api/news/public/') && ['GET','HEAD'].includes(req.method)) { json(res, 200, await service.publicDetail(pathname.slice('/api/news/public/'.length))); return true; }
            if (pathname.startsWith('/api/news/media/') && ['GET','HEAD'].includes(req.method)) {
                const asset = pathname.slice('/api/news/media/'.length);
                if (!require('../../noticias/content').assetPath(asset)) throw new NewsError(404, 'Imagen no encontrada.');
                const token = tokenOf(req);
                const response = await service.request(`/storage/v1/object/authenticated/news-images/${asset}`, { token });
                res.writeHead(200, { 'Content-Type':response.headers.get('content-type') || 'application/octet-stream', 'X-Content-Type-Options':'nosniff', 'Content-Disposition':'inline' });
                res.end(req.method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer())); return true;
            }
            if (!pathname.startsWith('/api/news/admin')) throw new NewsError(404, 'Recurso no encontrado.');
            const who = await service.identity(tokenOf(req)); service.allow(who, 'news_access');
            if (pathname === '/api/news/admin/import-docx' && req.method === 'POST') {
                service.allow(who, 'news_create');
                const file = await read(req, 2 * 1024 * 1024, true);
                let document;
                try { document = require('./import-docx.cjs').importDocx(file); }
                catch (error) {
                    if (error.code === 'ERR_BUFFER_TOO_LARGE') throw new NewsError(413, 'El contenido del Word supera los 2 MB.');
                    if (error instanceof RangeError || error.code) throw new NewsError(400, 'El archivo Word está dañado o no es compatible.');
                    throw new NewsError(400, error.message);
                }
                json(res, 200, { document });
                return true;
            }
            if (pathname === '/api/news/admin/stats' && req.method === 'GET') { json(res, 200, await service.stats(who)); return true; }
            if (pathname === '/api/news/admin/images' && req.method === 'POST') { json(res, 201, await service.upload(who, await read(req, 5 * 1024 * 1024, true), (req.headers['content-type'] || '').split(';')[0])); return true; }
            if (pathname === '/api/news/admin/articles') {
                if (req.method === 'GET') {
                    const page = Number(url.searchParams.get('page') || 0); if (!Number.isInteger(page) || page < 0 || page > 100000) throw new NewsError(400, 'Página inválida.');
                    json(res, 200, await service.listAdmin(who, page, url.searchParams.get('q') || '', url.searchParams.get('state') || '')); return true;
                }
                if (req.method === 'POST') { json(res, 201, await service.save(who, null, await read(req))); return true; }
            }
            const match = pathname.match(/^\/api\/news\/admin\/articles\/([0-9a-f-]+)(\/state)?$/);
            if (match) {
                if (req.method === 'GET' && !match[2]) json(res, 200, await service.get(who, match[1]));
                else if (req.method === 'PATCH' && !match[2]) json(res, 200, await service.save(who, match[1], await read(req)));
                else if (req.method === 'POST' && match[2]) json(res, 200, await service.transition(who, match[1], await read(req)));
                else if (req.method === 'DELETE' && !match[2]) json(res, 200, await service.remove(who, match[1]));
                else throw new NewsError(405, 'Método no permitido.');
                return true;
            }
            throw new NewsError(404, 'Recurso no encontrado.');
        } catch (error) { json(res, error.status || 500, { error:error.status ? error.message : 'No se pudo completar la operación de Noticias.' }); return true; }
    };
}
module.exports = { createNewsApi };
