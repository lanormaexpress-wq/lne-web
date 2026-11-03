'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createDemoOptions } = require('../lib/news/demo.cjs');
const { assertDemoAllowed, isLocalDemoRequest } = require('../lib/news/demo-guard.cjs');
const { createServer } = require('../scripts/noticias-local.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Usuario/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(__dirname,'..'), output = path.join(__dirname,'noticias-output');
fs.mkdirSync(output,{recursive:true});
const directory = fs.mkdtempSync(path.join(output,'demo-data-'));
let options, server, browser;
const passed = [], errors = [], remote = [];
async function start(port = 0) {
    options = createDemoOptions(root,{directory}); server = createServer(options); server.on('close',options.release);
    await new Promise((resolve,reject) => {server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
    return `http://127.0.0.1:${server.address().port}`;
}
async function stop() {if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));server=null;}options?.release();}
async function main() {
    assert.throws(()=>assertDemoAllowed(root,{NODE_ENV:'production'}),/producción/);
    assert.throws(()=>assertDemoAllowed(root,{RENDER:'true'}),/hosting/);
    assert(!isLocalDemoRequest({socket:{remoteAddress:'192.168.1.10'},headers:{}}));
    const forbidden = spawnSync(process.execPath,['scripts/noticias-demo.cjs'],{cwd:root,encoding:'utf8',windowsHide:true,env:{...process.env,NODE_ENV:'production'},timeout:10000});
    assert.equal(forbidden.status,1);assert.match(forbidden.stderr,/producción/);
    const base = await start();
    assert.equal((await fetch(base+'/api/news/admin/articles')).status,401);
    assert.equal((await fetch(base+'/noticias',{headers:{'X-Forwarded-For':'192.168.1.2'}})).status,403);
    assert.equal((await fetch(base+'/.news-demo/state.json')).status,403);
    assert.equal((await fetch(base+'/api/news/auth/login',{method:'POST',headers:{Origin:'https://otro.example','Content-Type':'application/json'},body:'{}'})).status,403);
    const invalid = await fetch(base+'/api/news/auth/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({email:'owner@test.local',password:'test-only-password'})});assert(!invalid.ok);
    const knownToken = await fetch(base+'/api/news/admin/articles',{headers:{Authorization:'Bearer owner-token'}});assert.equal(knownToken.status,401);
    const shell = await (await fetch(base+'/noticias')).text();assert(!/https?:\/\/[^\"]+\"[^>]*rel="stylesheet"/.test(shell));assert(!shell.includes('fonts.googleapis.com'));assert(shell.includes('lne-news-mode'));
    passed.push('Demo explícita: producción y hosting rechazados; acceso remoto/proxy y CSRF bloqueados; tokens de pruebas no válidos; datos privados bloqueados');
    browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    await context.route('**/*',route=>{const u = new URL(route.request().url());if(u.origin!==base){remote.push(route.request().url());return route.abort();}return route.continue();});
    const page = await context.newPage();page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
    await page.goto(base+'/noticias/tramites-lenguaje-cercano');await page.locator('.lne-news-detail').waitFor();
    assert.match(await page.locator('.news-demo-banner').innerText(),/MODO DEMOSTRACIÓN — SIN PUBLICACIÓN REAL/);
    const before = page.url();await page.locator('a[href^="https://"]').first().evaluate(a=>a.click());assert.equal(page.url(),before);assert.match(await page.locator('#news-demo-offline').innerText(),/deshabilitados/);
    await page.goto(base+'/noticias');await page.locator('.lne-news-row').last().waitFor();assert.equal(await page.locator('.lne-news-feature,.lne-news-row').count(),7);
    await page.evaluate(async()=>Promise.all([...document.querySelectorAll('.lne-news img')].map(img=>img.decode())));await page.screenshot({path:path.join(output,'demo-noticias.png'),fullPage:true});
    await page.locator('.news-demo-banner a[href="/admin/noticias"]').click();await page.locator('#news-demo-enter:visible').waitFor();await page.locator('#news-demo-enter').click();await page.locator('.news-inbox').waitFor();
    assert.match(await page.locator('#user-email').innerText(),/demo@lne.local/);
    const cookieNames=(await context.cookies()).map(cookie=>cookie.name);assert(cookieNames.includes('news_demo_access'));assert(!cookieNames.includes('news_access'));
    await page.getByRole('button',{name:'Crear noticia',exact:true}).click();
    const form = page.locator('#news-section');
    for(const [name,value] of Object.entries({title:'Publicación creada en demostración local',subtitle:'Subtítulo conservado sin una base de datos real',introduction:'Esta noticia se está creando desde el administrador de demostración.',summary:'Un resumen local para verificar el diseño y la publicación simulada.',category:'Demostración jurídica',author_name:'Autor de demostración',impact:'Sin efectos jurídicos: únicamente una revisión de la interfaz local.'}))await form.locator(`[name="${name}"]`).fill(value);
    await page.locator('#news-document').fill('Un párrafo creado y editado dentro de la demostración.');
    await page.evaluate(()=>{const host=document.getElementById('news-document'),range=document.createRange();range.selectNodeContents(host);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);host.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));});
    await page.getByRole('button',{name:'Negrita',exact:true}).click();await page.getByRole('button',{name:'Cursiva',exact:true}).click();
    await page.locator('#news-cover-file').setInputFiles(path.join(root,'assets','imagenes','logo.png'));await page.locator('.news-cover-preview img').waitFor();await form.locator('[name="cover_alt"]').fill('Imagen de demostración local');
    await form.locator('[name="cover_x"]').evaluate(input=>{input.value='25';input.dispatchEvent(new Event('input',{bubbles:true}));});
    await page.getByRole('button',{name:'Añadir fuente',exact:true}).click();await form.locator('[name="source-label"]').fill('Referencia interna de demostración');await form.locator('[name="source-url"]').fill('/noticias');
    await page.locator('#news-save').click();await page.locator('.news-editor-status').filter({hasText:'Revisión 1'}).waitFor();
    let saved = structuredClone([...options.rows.values()].find(row=>row.slug==='publicacion-creada-en-demostracion-local'));assert(saved);assert.equal(saved.document.content[0].runs[0].bold,true);assert.equal(saved.document.content[0].runs[0].italic,true);
    const stored = JSON.parse(fs.readFileSync(path.join(directory,'state.json'),'utf8'));assert(stored.rows.some(([id])=>id===saved.id));assert(!JSON.stringify(stored).includes(options.demo.password));
    await page.reload();await page.locator('.news-inbox').waitFor();await page.locator('.news-inbox-row').filter({hasText:'Publicación creada en demostración local'}).getByRole('button',{name:'Abrir',exact:true}).click();
    assert.equal(await form.locator('[name="subtitle"]').inputValue(),'Subtítulo conservado sin una base de datos real');await page.locator('#news-document strong em').waitFor();
    await form.locator('[name="title"]').fill('Publicación local editada y recuperada');await page.locator('#news-document').fill('Este párrafo también se modificó después de recuperar el borrador.');
    await page.locator('#news-cover-file').setInputFiles(path.join(root,'assets','imagenes','logo5.png'));await page.waitForFunction(()=>document.querySelector('.news-editor-status')?.textContent.includes('cambios sin guardar'));
    await page.locator('#news-save').click();await page.locator('.news-editor-status').filter({hasText:'Revisión 2'}).waitFor();
    const updated=options.rows.get(saved.id);assert.notEqual(updated.document.cover.path,saved.document.cover.path);
    await page.getByRole('button',{name:'Previsualizar',exact:true}).click();await page.locator('.news-preview-dialog[open]').waitFor();assert.match(await page.locator('.news-preview-dialog').innerText(),/Publicación local editada/);await page.locator('.news-preview-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
    for(const [state,label] of [['revision','Enviar a revisión'],['aprobado','Aprobar'],['publicado','Publicar en demo']]){await page.getByRole('button',{name:label,exact:true}).click();await page.locator('.news-editor-status').filter({hasText:'Estado: '+{revision:'En revisión',aprobado:'Aprobado',publicado:'Publicado'}[state]}).waitFor();}
    await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(output,'demo-editor.png'),fullPage:true});
    await page.goto(base+'/noticias');await page.locator('.lne-news-feature h2').filter({hasText:'Publicación local editada'}).waitFor();assert.equal(await page.locator('.lne-news-feature,.lne-news-row').count(),7);
    await page.locator('.lne-news-feature .lne-news-read').click();await page.locator('.lne-news-detail').waitFor();assert.match(await page.locator('.lne-news-prose').innerText(),/párrafo también se modificó/);
    const source = await page.locator('.lne-news-detail-cover img').getAttribute('src'), media = await fetch(base+source);assert.equal(media.status,200);assert.equal(Buffer.from(await media.arrayBuffer()).length,fs.statSync(path.join(root,'assets','imagenes','logo5.png')).size);
    passed.push('Administrador real del módulo con transporte local: acceso por botón, crear, formato, imagen, guardar, recargar, editar, cambiar portada, previsualizar, revisar, aprobar y publicar en Noticias');
    const port = server.address().port;await stop();await start(port);
    await page.goto(base+'/noticias/publicacion-creada-en-demostracion-local');await page.locator('.lne-news-detail h1').filter({hasText:'Publicación local editada'}).waitFor();
    const persisted=options.rows.get(updated.id);assert(persisted);assert.equal(persisted.state,'publicado');assert.equal(persisted.document.content[0].runs[0].text,updated.document.content[0].runs[0].text);assert(fs.existsSync(path.join(directory,'state.json.bak')));
    await page.locator('.news-demo-banner a[href="/admin/noticias"]').click();await page.locator('#news-demo-enter:visible').waitFor();await page.locator('#news-demo-enter').click();await page.locator('.news-inbox').waitFor();assert.match(await page.locator('.news-inbox').innerText(),/Publicación local editada/);
    passed.push('Reinicio completo del servidor: se recuperan noticias, versiones publicadas, imágenes y archivo; sesiones de demo nuevas sin almacenar credenciales');
    for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});await page.goto(base+'/noticias');await page.locator('.lne-news-feature').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Noticias ${width}`);if(width===390){await page.evaluate(async()=>Promise.all([...document.querySelectorAll('.lne-news img')].map(img=>img.decode())));await page.screenshot({path:path.join(output,'demo-movil.png'),fullPage:true});}await page.goto(base+'/admin/noticias');await page.locator('.news-inbox').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Admin ${width}`);}
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    passed.push('Aviso visible, responsive sin desbordamientos, cero errores de JavaScript y cero solicitudes externas');
    const normal = createServer({config:{url:'http://127.0.0.1:55431',key:''}});await new Promise(resolve=>normal.listen(0,'127.0.0.1',resolve));
    const normalBase=`http://127.0.0.1:${normal.address().port}`;assert.equal((await fetch(normalBase+'/api/news/demo/access')).status,404);assert.equal((await fetch(normalBase+'/api/news/public')).status,503);normal.closeAllConnections();await new Promise(resolve=>normal.close(resolve));
    passed.push('Integración real preservada: el arranque normal no habilita acceso demo ni sustituye Supabase ausente');
    fs.writeFileSync(path.join(output,'report-demo.json'),JSON.stringify({passed,errors,externalRequests:remote,realSupabaseUsed:false,localDiskPersistenceVerified:true},null,2));console.log(JSON.stringify({passed,errors,externalRequests:0,localDiskPersistenceVerified:true},null,2));
}
main().catch(async error=>{console.error(error);process.exitCode=1;if(browser){const page=browser.contexts()[0]?.pages()[0];await page?.screenshot({path:path.join(output,'demo-failure.png'),fullPage:true}).catch(()=>{});}}).finally(async()=>{
    await browser?.close();await stop();
    const resolved=path.resolve(directory);if(resolved.startsWith(path.resolve(output)+path.sep)&&path.basename(resolved).startsWith('demo-data-'))fs.rmSync(resolved,{recursive:true,force:true});
});
