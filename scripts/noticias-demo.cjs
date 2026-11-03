'use strict';
// Only this explicit launcher enables the demo. Never an env flag or fallback.
const path = require('node:path');
const { createDemoOptions } = require('../lib/news/demo.cjs');
const { createServer } = require('./noticias-local.cjs');
try {
    const root = path.resolve(__dirname, '..'), options = createDemoOptions(root);
    const server = createServer(options), port = Number(process.env.PORT || 3100);
    server.on('close', options.release); process.once('exit', options.release);
    server.on('error', error => { options.release(); console.error(error.code === 'EADDRINUSE' ? `El puerto ${port} está ocupado. Detén el servidor anterior o define PORT=3101.` : error.message); process.exitCode = 1; });
    for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => { server.closeAllConnections(); server.close(); });
    server.listen(port, '127.0.0.1', () => {
        console.log('MODO DEMOSTRACIÓN — SIN PUBLICACIÓN REAL');
        console.log(`Noticias: http://127.0.0.1:${port}/noticias`);
        console.log(`Administrador: http://127.0.0.1:${port}/admin/noticias · Botón «Entrar en la demostración»`);
        console.log('Guardado local en .news-demo/; sin Supabase, internet ni programas adicionales.');
    });
} catch (error) { console.error(error.message); process.exitCode = 1; }
