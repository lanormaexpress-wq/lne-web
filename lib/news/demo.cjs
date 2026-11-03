'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const { assertDemoAllowed } = require('./demo-guard.cjs');
const { createSimulatedTransport } = require('./simulated-transport.cjs');
const C = require('../../noticias/content');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function createDemoOptions(root, { directory = path.join(root, '.news-demo') } = {}) {
    assertDemoAllowed(root);
    directory = path.resolve(directory);
    fs.mkdirSync(directory, { recursive:true });
    const stateFile = path.join(directory, 'state.json'), lockFile = path.join(directory, 'server.lock');
    if (fs.existsSync(lockFile)) {
        const previous = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
        if (!Number.isInteger(previous.pid) || previous.pid <= 0) throw Error('El bloqueo local está dañado; revisa .news-demo/server.lock sin borrar los datos.');
        let alive = true;
        try { process.kill(previous.pid, 0); } catch (error) { if (error.code === 'ESRCH') alive = false; }
        if (alive) throw Error('Ya hay una demostración usando esta carpeta de datos. Detén ese servidor antes de iniciar otro.');
        fs.unlinkSync(lockFile);
    }
    const lock = fs.openSync(lockFile, 'wx'); fs.writeFileSync(lock, JSON.stringify({ pid:process.pid })); fs.closeSync(lock);
    let released = false;
    const release = () => { if (!released) { released = true; if (fs.existsSync(lockFile)) fs.unlinkSync(lockFile); } };
    const owner = { email:'demo@lne.local', password:randomBytes(24).toString('base64url'), token:randomBytes(32).toString('base64url'), refreshToken:randomBytes(32).toString('base64url') };
    function imageFile(key) {
        if (!C.assetPath(key)) throw Error('Referencia de imagen local inválida.');
        return path.join(directory, 'images', ...key.split('/'));
    }
    function persist(store) {
        const objects = [];
        for (const [key, value] of store.objects) {
            const file = imageFile(key);
            if (value.bytes) { fs.mkdirSync(path.dirname(file), { recursive:true }); if (!fs.existsSync(file)) fs.writeFileSync(file, value.bytes, { flag:'wx' }); }
            if (!fs.existsSync(file)) throw Error('Falta una imagen guardada de la demostración.');
            objects.push([key, { mime:value.mime }]);
            store.objects.set(key, { file, mime:value.mime });
        }
        const data = { version:1, environment:'MODO DEMOSTRACIÓN — SIN PUBLICACIÓN REAL', saved_at:new Date().toISOString(), rows:[...store.rows], publications:[...store.publications], assets:[...store.assets], objects };
        const temporary = stateFile + '.tmp';
        fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { mode:0o600 });
        if (fs.existsSync(stateFile)) fs.copyFileSync(stateFile, stateFile + '.bak');
        fs.renameSync(temporary, stateFile);
    }
    const transport = createSimulatedTransport({ seed:false, accounts:{ owner }, key:'demo-isolated-placeholder', onMutation:persist });
    try {
        transport.objects.clear(); transport.assets.clear();
        if (fs.existsSync(stateFile)) {
            const data = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
            if (data.version !== 1 || !['rows','publications','assets','objects'].every(name => Array.isArray(data[name]))) throw Error('Formato de datos de demostración no reconocido.');
            for (const [key, value] of data.objects) {
                const file = imageFile(key);
                if (!fs.existsSync(file) || !['image/png','image/jpeg','image/webp'].includes(value.mime)) throw Error('No se encuentra una imagen guardada.');
                transport.objects.set(key, { file, mime:value.mime });
            }
            for (const [key, value] of data.assets) {
                if (!C.assetPath(key) || !transport.objects.has(key)) throw Error('Registro de imagen inválido.');
                transport.assets.set(key, value);
            }
            for (const [key, value] of data.rows) {
                if (!UUID.test(key) || !UUID.test(value.author_id) || !C.states.includes(value.state) || !Number.isInteger(value.revision)) throw Error('Registro editorial inválido.');
                const document = C.validate(value.document);
                if (C.paths(document).some(key => !transport.objects.has(key))) throw Error('El artículo referencia una imagen ausente.');
                transport.rows.set(key, { ...value, document, title:document.title, slug:document.slug, category:document.category });
            }
            for (const [key, value] of data.publications) {
                if (!transport.rows.has(key)) throw Error('Publicación sin artículo de origen.');
                const document = C.validate(value.document);
                if (C.paths(document).some(key => !transport.objects.has(key))) throw Error('La publicación referencia una imagen ausente.');
                transport.publications.set(key, { ...value, document, asset_paths:C.paths(document) });
            }
        } else {
            seed(root, transport); persist(transport);
        }
    } catch (error) { release(); throw Error(`No se pudo abrir la demostración: ${error.message} Los archivos se conservan en ${directory}; no se reiniciaron los datos.`); }
    return { ...transport, config:{...transport.config,demonstration:true}, demo:{ email:owner.email, password:owner.password }, release, directory };
}
function seed(root, store) {
    const context = { window:{}, structuredClone };
    require('node:vm').runInNewContext(fs.readFileSync(path.join(root, 'noticias/demo-data.js'), 'utf8'), context);
    const originals = context.window.LNENewsRepository.list();
    const files = ['fondo-poster.png','icono-civil.png','icono-consti.png','domicile_vs_non_domicile.png'];
    const count = Math.max(originals.length, 10);
    for (let i = 0; i < count; i++) {
        const story = originals[i % originals.length], id = randomUUID(), imagePath = `${store.ids.owner}/${randomUUID()}.png`;
        const bytes = fs.readFileSync(path.join(root, 'assets', 'imagenes', files[i % files.length]));
        store.objects.set(imagePath, { bytes, mime:'image/png' }); store.assets.set(imagePath, { path:imagePath, owner_id:store.ids.owner, mime:'image/png', size:bytes.length });
        const older = i >= originals.length;
        const slug = older ? 'archivo-demo-' + (i - originals.length + 1) : story.slug;
        const title = older ? `Archivo de demostración: ${story.title}` : story.title;
        const doc = C.validate({ version:1, title, slug,
            subtitle:story.subtitle || 'Historia ficticia para explorar el módulo editorial de La Norma Express.', summary:story.description, category:story.category, author_name:story.author_name || 'Redacción de demostración', introduction:story.introduction, impact:story.impact,
            cover:{ path:imagePath, alt:story.imageAlt || 'Imagen local de referencia para una noticia ficticia', caption:story.imageCaption || 'Contenido de demostración. Sin publicación real.', x:50,y:50 },
            content:story.blocks ? story.blocks.map(block => block.type === 'heading' ? { type:'heading', runs:[{ text:block.text }] } : block.type === 'list' ? { type:'list', ordered:false, items:block.items.map(text => [{ text }]) } : { type:'paragraph', runs:block.parts || [{ text:block.text || '' }] }) : [{ type:'paragraph', runs:[{ text:story.introduction }] }],
            sources:story.sources?.length ? story.sources : [{ label:'Contenido ficticio: referencia interna de demostración', url:'/noticias' }] });
        const date = new Date(Date.UTC(2026,9,28 - i,12)).toISOString();
        store.rows.set(id, { id, document:doc, title:doc.title, slug:doc.slug, summary:doc.summary, category:doc.category, author_id:store.ids.owner, state:'publicado', revision:4, created_at:date, updated_at:date, published_at:date });
        store.publications.set(id, { article_id:id, document:structuredClone(doc), slug:doc.slug, title:doc.title, category:doc.category, revision:4, asset_paths:C.paths(doc), published_at:date });
    }
}
module.exports = { createDemoOptions };
