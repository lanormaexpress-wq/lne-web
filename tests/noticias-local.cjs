'use strict';
// Contract + browser tests with an EXPLICIT fake Supabase transport. No DB assertions.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createServer}=require('../scripts/noticias-local.cjs'),{createFixture}=require('./news-fixture.cjs');
const C=require('../noticias/content'),{createService}=require('../lib/news/service.cjs'),{assertLocal}=require('../lib/news/config.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Usuario/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fixture=createFixture(),server=createServer(fixture),out=path.join(__dirname,'noticias-output');fs.mkdirSync(out,{recursive:true});
server.listen(0,'127.0.0.1',async()=>{
 let browser;const base=`http://127.0.0.1:${server.address().port}`,passed=[],errors=[],remote=[];
 const request=async(url,method='GET',body,token)=>{const response=await fetch(base+url,{method,headers:{Origin:base,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:response.status,body:await response.json()};};
 try{
  for(const url of ['https://higdtttcndqzapkenets.supabase.co','https://example.org','http://127.0.0.1.evil.test:55431','http://localhost:55431@remote.test'])assert.throws(()=>assertLocal({url}));
  const validated=C.validate(fixture.document('Texto <script> no ejecutable','texto-seguro'));
  assert.equal(validated.content[1].runs[0].text,'Texto con ');
  assert.equal(C.safeLink('javascript:alert(1)'),'');assert.equal(C.safeLink('//evil.test'),'');assert.equal(C.safeLink('/\\evil.test'),'');
  assert.throws(()=>C.validate({...validated,content:[{type:'html',html:'<script>alert(1)</script>'}]}));
  assert.throws(()=>C.validate({...validated,cover:{path:'https://remote.test/x.png'}}));
  const localOnly=createService({url:'http://127.0.0.1:55431',key:''});await assert.rejects(localOnly.listPublic(),/Supabase local no está configurado/);
  passed.push('Guardia loopback, fallo explícito sin configuración, documento estructurado, espacios de formato y enlaces seguros');
  assert.equal((await request('/api/news/admin/articles')).status,401);
  assert.equal((await fetch(base+'/api/news/admin/articles',{method:'POST',headers:{Origin:'https://evil.test'},body:'{}'})).status,403);
  for(const url of ['/.env.news.local','/.news-local-credentials.json','/supabase/news-schema.sql','/server.js','/lib/news/config.cjs','/Server.js','/Lib/public-seo.js','/Package.json'])assert.equal((await fetch(base+url)).status,403,url);
  const cfg=await request('/api/config/supabase');assert(!JSON.stringify(cfg.body).includes('test-anon'));assert(!JSON.stringify(cfg.body).includes('SERVICE_ROLE'));
  const s=createService(fixture.config,fixture.fetchImpl),writer=await s.identity('writer-token'),reviewer=await s.identity('reviewer-token');
  const draft=await s.save(writer,null,{document:fixture.document('Borrador privado de prueba','borrador-privado')});
  assert.equal((await request('/api/news/public/borrador-privado')).status,404);
  await assert.rejects(s.transition(writer,draft.id,{state:'publicado',revision:draft.revision}),/permiso/);
  await assert.rejects(s.save(writer,draft.id,{document:draft.document,revision:999}),/Otra sesión/);
  await assert.rejects(s.upload(writer,Buffer.from('<svg onload="alert(1)"/>'),'image/svg+xml'),/PNG/);
  await assert.rejects(s.transition(reviewer,draft.id,{state:'publicado',revision:draft.revision}),/pasar/);
  const uploaded=await s.upload(writer,fixture.png,'image/png');assert(C.assetPath(uploaded.path));
  assert.equal((await fetch(base+C.media(uploaded.path))).status,403);
  passed.push('API exige sesión y origen; redactor sin publicación; conflicto de revisión; SVG rechazado; borrador e imagen privada invisibles al visitante (transporte simulado)');
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  const allowedOrigins=new Set([base]);
  await context.route('**/*',route=>{if(!allowedOrigins.has(new URL(route.request().url()).origin)){remote.push(route.request().url());return route.abort();}return route.continue();});
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
  await page.goto(base+'/noticias');await page.locator('.lne-news-row').last().waitFor();
  assert.equal(await page.locator('.lne-news-feature').count(),1);assert.equal(await page.locator('.lne-news-row').count(),6);
  assert.equal(new Set(await page.locator('.lne-news-feature h2 a,.lne-news-row h2 a').evaluateAll(links=>links.map(a=>a.href))).size,7);
  await page.locator('.lne-news-archive-link').click();await page.locator('.lne-news-pagination').waitFor();assert.equal(await page.locator('.lne-news-row').count(),12);
  await page.goto(base+'/noticias');await page.locator('.lne-news-feature').waitFor();
  await page.evaluate(()=>window.__newsSpa='persistent');await page.locator('.lne-news-feature .lne-news-read').click();await page.locator('.lne-news-detail').waitFor();assert.equal(await page.evaluate(()=>window.__newsSpa),'persistent');
  await page.goBack();await page.locator('.lne-news-feature').waitFor();await page.goForward();await page.locator('.lne-news-detail').waitFor();await page.reload();await page.locator('.lne-news-detail').waitFor();
  passed.push('Portada con exactamente siete noticias distintas, archivo sin borrar anteriores con paginación de 12, detalle, historial SPA y recarga');
  await page.goto(base+'/admin/noticias');await page.locator('#login-view:not([hidden])').waitFor();
  await page.locator('#login-email').fill('owner@test.local');await page.locator('#login-password').fill('test-only-password');await page.locator('#login-submit').click();
  await page.locator('.news-inbox').waitFor();assert.equal(await page.locator('[data-admin-section="news"]:visible').count(),1);
  await page.getByRole('button',{name:'Crear noticia',exact:true}).click();
  const form=page.locator('#news-section');
  await form.locator('[name="title"]').fill('Noticia creada desde el editor visual');
  await form.locator('[name="subtitle"]').fill('Subtítulo que se conserva al guardar');
  await form.locator('[name="introduction"]').fill('Introducción del artículo verificado por el navegador.');
  await form.locator('[name="summary"]').fill('Resumen de la noticia creada y publicada en esta prueba.');
  await form.locator('[name="category"]').fill('Derecho público');await form.locator('[name="author_name"]').fill('Redacción de pruebas');
  await form.locator('[name="impact"]').fill('Impacto práctico conservado entre guardado y reapertura.');
  await form.locator('#news-document').fill('Texto con formato y lectura editorial.');
  await page.evaluate(()=>{const node=document.getElementById('news-document').firstChild,range=document.createRange();range.selectNodeContents(node);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);document.getElementById('news-document').dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));});
  await page.getByRole('button',{name:'Negrita',exact:true}).click();assert.equal(await form.locator('#news-document b,#news-document strong').count(),1);
  await page.getByRole('button',{name:'Cursiva',exact:true}).click();assert.equal(await form.locator('#news-document i,#news-document em').count(),1);
  await page.getByRole('button',{name:'Insertar enlace',exact:true}).click();await page.locator('.news-link-dialog [name="link-url"]').fill('https://example.org/formato');await page.locator('.news-link-dialog').getByRole('button',{name:'Aplicar enlace',exact:true}).click();
  assert.equal(await form.locator('#news-document a[href="https://example.org/formato"]').count(),1);
  await form.locator('#news-document').focus();await page.keyboard.press('Control+End');await page.keyboard.press('Enter');await page.getByRole('button',{name:'Párrafo',exact:true}).click();await page.keyboard.type('Sección adicional');await page.getByRole('button',{name:'Subtítulo',exact:true}).click();
  await page.keyboard.press('End');await page.keyboard.press('Enter');await page.getByRole('button',{name:'Párrafo',exact:true}).click();await page.getByRole('button',{name:'Viñetas',exact:true}).click();await page.keyboard.type('Primer punto');await page.keyboard.press('Enter');await page.keyboard.type('Segundo punto');await page.keyboard.press('Enter');await page.keyboard.press('Enter');
  await form.locator('#news-inline-file').setInputFiles(path.join(__dirname,'..','assets','imagenes','fondo-poster.png'));await form.locator('.news-doc-image').waitFor();await form.locator('[name="image-alt"]').fill('Imagen dentro del artículo');await form.locator('[name="image-caption"]').fill('Pie de foto interior');
  const initialImageIndex=await form.locator('.news-doc-image').evaluate(node=>[...node.parentNode.children].indexOf(node));await form.locator('.news-doc-image').getByRole('button',{name:'Subir',exact:true}).click();assert(await form.locator('.news-doc-image').evaluate(node=>[...node.parentNode.children].indexOf(node))<initialImageIndex);
  await form.locator('#news-cover-file').setInputFiles(path.join(__dirname,'..','assets','imagenes','fondo-poster.png'));await form.locator('.news-cover-preview img').waitFor();
  await form.locator('[name="cover_alt"]').fill('Portada del artículo de prueba');
  await form.locator('[name="cover_x"]').evaluate(input=>{input.value='30';input.dispatchEvent(new Event('input',{bubbles:true}));});await form.locator('[name="cover_y"]').evaluate(input=>{input.value='65';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.getByRole('button',{name:'Añadir fuente',exact:true}).click();await form.locator('[name="source-label"]').fill('Fuente de prueba');await form.locator('[name="source-url"]').fill('https://example.org/noticia');
  await page.locator('#news-save').click();await page.locator('.news-editor-status').filter({hasText:'Revisión 1'}).waitFor();
  const created=[...fixture.rows.values()].find(row=>row.slug==='noticia-creada-desde-el-editor-visual');assert(created);assert.equal(created.document.content[0].runs[0].bold,true);assert.equal(created.document.cover.x,30);
  assert(created.document.content[0].runs[0].italic);assert.equal(created.document.content[0].runs[0].href,'https://example.org/formato');assert(created.document.content.some(block=>block.type==='heading'));assert(created.document.content.some(block=>block.type==='list'));assert.equal(created.document.content.find(block=>block.type==='image').image.caption,'Pie de foto interior');
  await page.getByRole('button',{name:'← Bandeja',exact:true}).click();await page.locator('.news-inbox').waitFor();await page.locator('.news-inbox-row').filter({hasText:'Noticia creada desde'}).getByRole('button',{name:'Abrir',exact:true}).click();
  await page.locator('#news-document strong').first().waitFor();assert.equal(await form.locator('[name="subtitle"]').inputValue(),'Subtítulo que se conserva al guardar');assert.equal(await form.locator('.news-doc-image [name="image-alt"]').inputValue(),'Imagen dentro del artículo');
  await page.getByRole('button',{name:'Previsualizar',exact:true}).click();await page.locator('.news-preview-dialog[open]').waitFor();assert.match(await page.locator('.news-preview-dialog .lne-news-prose').innerText(),/Impacto práctico/);await page.locator('.news-preview-dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
  for(const [state,label]of[['revision','Enviar a revisión'],['aprobado','Aprobar'],['publicado','Publicar versión']]){await page.getByRole('button',{name:label,exact:true}).click();await page.locator('.news-editor-status').filter({hasText:'Estado: '+C.labels[state]}).waitFor();}
  assert(fixture.publications.has(created.id));
  await form.locator('[name="summary"]').fill('Una revisión que todavía no está publicada.');await page.locator('#news-save').click();await page.locator('.news-editor-status').filter({hasText:'Estado: Borrador'}).waitFor();
  assert(!fixture.publications.get(created.id).document.summary.includes('todavía'));
  await page.reload();await page.locator('.news-inbox').waitFor();await page.locator('.news-inbox-row').filter({hasText:'Noticia creada desde'}).getByRole('button',{name:'Abrir',exact:true}).click();assert.equal(await form.locator('[name="summary"]').inputValue(),'Una revisión que todavía no está publicada.');
  passed.push('Administrador existente: acceso, creación, PNG a Storage de prueba, formato, encuadre, guardado y reapertura, previa, revisión, aprobación, publicación y nueva revisión sin alterar snapshot público');
  await page.screenshot({path:path.join(out,'admin-editor-fase2.png'),fullPage:true});
  await page.goto(base+'/noticias');await page.locator('.lne-news-feature').waitFor();assert.match(await page.locator('.lne-news-feature h2').innerText(),/Noticia creada desde/);
  await page.evaluate(async()=>{await Promise.all([...document.querySelectorAll('.lne-news img')].map(img=>img.decode()));});await page.screenshot({path:path.join(out,'desktop-fase2.png'),fullPage:true});
  await page.locator('.lne-news-feature .lne-news-read').click();await page.locator('.lne-news-detail').waitFor();await page.screenshot({path:path.join(out,'detalle-fase2.png'),fullPage:true});
  for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:900});
   for(const route of ['/noticias','/noticias/noticia-creada-desde-el-editor-visual','/noticias/archivo']){await page.goto(base+route);await page.locator('.lne-news h1').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${route} overflow ${width}`);if(width===390&&route==='/noticias'){await page.evaluate(async()=>Promise.all([...document.querySelectorAll('.lne-news img')].map(img=>img.decode())));await page.screenshot({path:path.join(out,'movil-fase2.png'),fullPage:true});}}
   await page.goto(base+'/admin/noticias');await page.locator('.news-inbox').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Admin overflow ${width}`);
  }
  passed.push('Responsive: listado, detalle, archivo y administrador a 320, 390, 768, 1024 y 1440px');
  await page.setViewportSize({width:1440,height:1000});
  for(const [url,selector]of[['/','.hero'],['/legislacion/codigo-civil','#contenedor-leyes'],['/formacion','#app-content h1'],['/formacion/contratos','#app-content h1']]){await page.goto(base+url);await page.locator(selector).first().waitFor();}
  await page.goto(base+'/admin/noticias');await page.locator('.news-inbox').waitFor();await page.locator('#logout-button').click();await page.locator('#login-view:not([hidden])').waitFor();await page.locator('#login-email').fill('writer@test.local');await page.locator('#login-password').fill('test-only-password');await page.locator('#login-submit').click();await page.locator('.news-inbox').waitFor();
  await page.locator('.news-inbox-row').filter({hasText:'Borrador privado de prueba'}).getByRole('button',{name:'Abrir',exact:true}).click();await page.locator('#news-document').waitFor();assert.equal(await page.locator('[data-transition="aprobado"]:visible').count(),0);assert.equal(await page.locator('[data-transition="publicado"]:visible').count(),0);
  await page.locator('#news-document').focus();await page.evaluate(()=>{const data=new DataTransfer();data.setData('text/html','<p>Texto <strong>seguro</strong><img src="/missing.png" onerror="window.__newsXss=1"><script>window.__newsXss=1</script><a href="javascript:alert(1)">enlace inseguro</a></p>');document.getElementById('news-document').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});
  assert.equal(await page.evaluate(()=>window.__newsXss),undefined);assert.equal(await page.locator('#news-document script,#news-document [onerror],#news-document a[href^="javascript:"]').count(),0);
  passed.push('Interfaz de redactor sin aprobar/publicar; pegado HTML con scripts, eventos y enlaces ejecutables convertido a contenido seguro');
  assert.deepEqual(errors,[]);assert(!remote.some(url=>/supabase|gemini|telegram|n8n/.test(url)));passed.push('Regresión visual local de Inicio, Código Civil, Formación y Contratos; sin errores de JavaScript ni solicitudes a producción');
  // A real runtime without Supabase must display a genuine error, never fixtures.
  const unavailable=createServer({config:{url:'http://127.0.0.1:55431',key:''}});await new Promise(resolve=>unavailable.listen(0,'127.0.0.1',resolve));
  const errorUrl=`http://127.0.0.1:${unavailable.address().port}`;const errorResponse=await fetch(errorUrl+'/api/news/public');assert.equal(errorResponse.status,503);const body=await errorResponse.json();assert.match(body.error,/Supabase local/);allowedOrigins.add(errorUrl);await page.goto(errorUrl+'/noticias');await page.locator('.lne-news-empty').waitFor();assert.match(await page.locator('.lne-news-empty').innerText(),/Supabase local/);unavailable.closeAllConnections();await new Promise(resolve=>unavailable.close(resolve));
  const emptyServer=createServer(createFixture(false));await new Promise(resolve=>emptyServer.listen(0,'127.0.0.1',resolve));const emptyUrl=`http://127.0.0.1:${emptyServer.address().port}`;allowedOrigins.add(emptyUrl);await page.goto(emptyUrl+'/noticias');await page.locator('.lne-news-empty').waitFor();assert.match(await page.locator('.lne-news-empty').innerText(),/primera noticia/);emptyServer.closeAllConnections();await new Promise(resolve=>emptyServer.close(resolve));passed.push('Estados de error por Supabase ausente y edición vacía, sin cargar datos ficticios como alternativa');
  fs.writeFileSync(path.join(out,'report-fase2.json'),JSON.stringify({mode:'EXPLICIT FAKE SUPABASE TRANSPORT · SQL/RLS NOT EXECUTED',passed,errors,productionRequests:0,supabaseRealPersistenceVerified:false,blockedRemoteRequests:[...new Set(remote)]},null,2));console.log(JSON.stringify({passed,errors,productionRequests:0,supabaseRealPersistenceVerified:false},null,2));
 }catch(error){console.error(error);process.exitCode=1;if(browser){const pages=browser.contexts().flatMap(ctx=>ctx.pages());if(pages[0])await pages[0].screenshot({path:path.join(out,'failure-fase2.png'),fullPage:true}).catch(()=>{});}}
 finally{await browser?.close();server.closeAllConnections();server.close();}
});
