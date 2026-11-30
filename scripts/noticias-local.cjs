'use strict';
// Independent of server.js: only the isolated NEWS_* Supabase configuration is read.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { createNewsApi } = require('../lib/news/http.cjs');
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.ico':'image/x-icon', '.mp4':'video/mp4', '.woff2':'font/woff2', '.ttf':'font/ttf' };
function shell(demo = false) {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
        .replace(/<script src="(?:dynamic-legislation|seo)\.js[^\"]*"><\/script>/g, '')
        .replace(/<script>\s*if \('serviceWorker' in navigator\)[\s\S]*?<\/script>/, '')
        .replace('<head>', '<head><meta name="robots" content="noindex,nofollow">')
        .replace('<div class="header-right-stack">', '<a href="/noticias" style="color:#1b263b;font-weight:bold;text-decoration:none;padding:8px">Noticias</a><div class="header-right-stack">');
    return demo ? demoShell(html) : html;
}
function demoShell(html) {
    return html.replace(/<link\b[^>]*href=["']https?:\/\/[^>]*>/gi, '')
        .replace(/<script\b[^>]*src=["']https?:\/\/[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace('</head>', '<meta name="lne-news-mode" content="demonstration"><link rel="stylesheet" href="/noticias/demo.css"><script src="/noticias/demo-ui.js" defer></script></head>');
}
function createServer(options = {}) {
    if (options.demo) require('../lib/news/demo-guard.cjs').assertDemoAllowed(root);
    const api = createNewsApi(root, options);
    return http.createServer(async (req, res) => {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com; img-src 'self' data:; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'");
        if (options.demo) {
            res.setHeader('X-LNE-Demonstration', 'local-only');
            res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'");
            if (!require('../lib/news/demo-guard.cjs').isLocalDemoRequest(req)) { res.writeHead(403); res.end('La demostración solo admite acceso local directo.'); return; }
        }
        const send = (status, type, body) => { res.writeHead(status, { 'Content-Type':type }); res.end(req.method === 'HEAD' ? undefined : body); };
        let pathname;
        try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
        catch (_) { return send(400, 'text/plain', 'Ruta inválida.'); }
        if (!/^(?:127\.0\.0\.1|localhost):\d+$/.test(req.headers.host || '')) return send(403, 'text/plain', 'Host local requerido.');
        if (await api(req, res, pathname)) return;
        if (!['GET', 'HEAD'].includes(req.method)) return send(405, 'text/plain', 'Método no permitido.');
        if (/^\/api(?:\/|$)/.test(pathname)) return send(503, 'application/json', JSON.stringify({ error:'Servicios externos deshabilitados en la demostración local.' }));
        if (/(?:^|\/)\./.test(pathname) || /^\/(?:scripts|lib|tests|migration|supabase|dev|node_modules|docs|admin-summary-editor|admin-converter)(?:\/|$)/i.test(pathname)) return send(403, 'text/plain', 'Archivo privado.');
        if (pathname === '/sw.js') return send(404, 'text/plain', 'Sin service worker en la demostración.');
        if (pathname === '/robots.txt') return send(200, 'text/plain', 'User-agent: *\nDisallow: /\n');
        if (pathname === '/noticias' || pathname.startsWith('/noticias/') && !path.extname(pathname)) {
            return send(200, types['.html'], shell(Boolean(options.demo)));
        }
        if (pathname === '/' || pathname === '/index.html' || pathname === '/admin' || !path.extname(pathname)) {
            let html = pathname === '/admin' || pathname === '/admin/noticias' ? fs.readFileSync(path.join(root, 'admin.html'), 'utf8').replace(/<script src="https:\/\/cdn\.jsdelivr\.net[^\"]*"><\/script>/g, '') : shell();
            if (options.demo) html = demoShell(html);
            return send(200, types['.html'], html);
        }
        const target = path.resolve(root, '.' + pathname);
        if (!target.startsWith(root + path.sep) || !types[path.extname(target)] || /(?:package(?:-lock)?\.json|server\.js)$/i.test(target)) return send(403, 'text/plain', 'Archivo privado.');
        fs.readFile(target, (error, body) => send(error ? 404 : 200, types[path.extname(target)], error ? 'Archivo no encontrado.' : options.demo && path.extname(target) === '.html' ? demoShell(body.toString('utf8')) : body));
    });
}
if (require.main === module) {
    const port = Number(process.env.PORT || 3100);
    createServer().listen(port, '127.0.0.1', () => console.log(`Noticias · Supabase LOCAL exclusivamente: http://127.0.0.1:${port}/noticias · Administrador: /admin/noticias`));
}
module.exports = { createServer };
