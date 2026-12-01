'use strict';
const fs = require('node:fs');
const path = require('node:path');
function assertDemoAllowed(root, environment = process.env) {
    if (String(environment.NODE_ENV || '').trim().toLowerCase() === 'production') throw Error('La demostración de Noticias está prohibida en producción.');
    if (['VERCEL','RENDER','NETLIFY','RAILWAY_ENVIRONMENT','WEBSITE_INSTANCE_ID','K_SERVICE'].some(name => environment[name])) throw Error('La demostración no se permite en entornos de hosting.');
    const git = path.join(root, '.git');
    if (!fs.existsSync(git)) throw Error('La demostración requiere el checkout local de desarrollo.');
    const directory = fs.statSync(git).isDirectory() ? git : path.resolve(root, fs.readFileSync(git, 'utf8').replace(/^gitdir:\s*/, '').trim());
    const head = fs.readFileSync(path.join(directory, 'HEAD'), 'utf8').trim();
    const allowed = ['ref: refs/heads/dev/noticias-fase-1', 'ref: refs/heads/dev/noticias-mejoras-editoriales'];
    if (!allowed.includes(head)) throw Error('La demostración solo puede iniciarse en dev/noticias-fase-1 o dev/noticias-mejoras-editoriales.');
}
function isLocalDemoRequest(req) {
    return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
        && !['forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto'].some(name => req.headers[name]);
}
module.exports = { assertDemoAllowed, isLocalDemoRequest };
