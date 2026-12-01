'use strict';
const fs = require('node:fs');
const path = require('node:path');
// Never read the application's .env or SUPABASE_* production variables.
function loadConfig(root) {
    const values = {};
    const file = path.join(root, '.env.news.local');
    if (fs.existsSync(file)) for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^(NEWS_[A-Z_]+)=(.*)$/); if (match) values[match[1]] = match[2].trim();
    }
    const get = key => process.env[key] || values[key] || '';
    const raw = get('NEWS_SUPABASE_URL') || 'http://127.0.0.1:55431';
    const url = new URL(raw);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw Error('Noticias solo acepta Supabase local por HTTP en loopback. No se permiten proyectos remotos.');
    return { url:url.origin, key:get('NEWS_SUPABASE_ANON_KEY'), serviceKey:get('NEWS_SUPABASE_SERVICE_ROLE_KEY') };
}
function assertLocal(config) {
    const parsed = new URL(config.url);
    if (parsed.protocol !== 'http:' || !['127.0.0.1','localhost'].includes(parsed.hostname) || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) throw Error('Conexión de Noticias fuera del entorno local.');
}
module.exports = { loadConfig, assertLocal };
