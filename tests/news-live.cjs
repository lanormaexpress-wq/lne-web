'use strict';
// REAL local Supabase smoke/security test. No fixtures, production, seeds or fallback.
// Creates uniquely named test accounts/articles in the isolated stack for inspection.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{randomUUID,randomBytes}=require('node:crypto');
const {loadConfig,assertLocal}=require('../lib/news/config.cjs'),{createService}=require('../lib/news/service.cjs'),catalog=require('../admin-permission-catalog');
async function main(){
 const config=loadConfig(path.resolve(__dirname,'..'));assertLocal(config);
 if(!config.key||!config.serviceKey){console.error('NO EJECUTADO: faltan Supabase local y sus claves en .env.news.local. No se usarán fixtures ni producción.');process.exitCode=2;return;}
 const service=createService(config),stamp=randomUUID().slice(0,8),actors={};
 async function admin(route,body){const response=await fetch(config.url+route,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:config.serviceKey,Authorization:'Bearer '+config.serviceKey,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(body)});assert(response.ok,`Local bootstrap HTTP ${response.status}`);return response.json();}
 for(const profile of ['writer','reviewer']){
  const email=`news-${profile}-${stamp}@test.local`,password=randomBytes(24).toString('base64url');
  const user=await admin('/auth/v1/admin/users',{email,password,email_confirm:true,app_metadata:{role:'editor'}});
  await admin('/rest/v1/admin_user_permissions',{user_id:user.id,profile,permissions:catalog.preset(profile)});
  const session=await service.json('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});actors[profile]=await service.identity(session.access_token);
 }
 const image=await service.upload(actors.writer,fs.readFileSync(path.join(__dirname,'..','assets','imagenes','fondo-poster.png')),'image/png');
 const document={version:1,title:'Verificación local '+stamp,slug:'verificacion-local-'+stamp,summary:'Artículo creado por la prueba de persistencia REAL local.',subtitle:'Prueba de guardado y reapertura',category:'Pruebas locales',author_name:'Prueba de integración local',introduction:'Contenido no editorial, usado para comprobar el sistema.',impact:'Ningún efecto jurídico: prueba de integración.',cover:{path:image.path,alt:'Imagen de prueba local',caption:'',x:35,y:60},content:[{type:'heading',runs:[{text:'Contexto'}]},{type:'paragraph',runs:[{text:'Texto '},{text:'destacado',bold:true},{text:' y '},{text:'cursivo',italic:true}]},{type:'list',ordered:true,items:[[{text:'Paso uno'}],[{text:'Paso dos'}]]}],sources:[{label:'Referencia de prueba',url:'https://example.org/prueba'}]};
 let row=await service.save(actors.writer,null,{document});assert.deepEqual((await service.get(actors.writer,row.id)).document,document);
 await assert.rejects(service.publicDetail(document.slug));
 // Direct Data API and Storage calls exercise real RLS, bypassing the news HTTP layer.
 let direct=await fetch(config.url+'/rest/v1/news_articles?select=id',{headers:{apikey:config.key,Authorization:'Bearer '+config.key},redirect:'error'});assert([401,403].includes(direct.status));
 direct=await fetch(config.url+'/storage/v1/object/authenticated/news-images/'+image.path,{headers:{apikey:config.key,Authorization:'Bearer '+config.key},redirect:'error'});assert(!direct.ok);
 await assert.rejects(service.transition(actors.writer,row.id,{state:'publicado',revision:row.revision}));
 await assert.rejects(service.request('/rest/v1/news_articles?id=eq.'+row.id,{method:'PATCH',token:actors.writer.token,body:{state:'publicado'}}));
 row=await service.transition(actors.writer,row.id,{state:'revision',revision:row.revision});row=await service.transition(actors.reviewer,row.id,{state:'aprobado',revision:row.revision});row=await service.transition(actors.reviewer,row.id,{state:'publicado',revision:row.revision});
 assert.equal((await service.publicDetail(document.slug)).document.title,document.title);
 direct=await fetch(config.url+'/storage/v1/object/authenticated/news-images/'+image.path,{headers:{apikey:config.key,Authorization:'Bearer '+config.key},redirect:'error'});assert(direct.ok);
 document.summary='Cambio aún pendiente de nueva aprobación.';row=await service.save(actors.writer,row.id,{document,revision:row.revision});assert.equal(row.state,'borrador');assert.notEqual((await service.publicDetail(document.slug)).document.summary,document.summary);
 await assert.rejects(service.save(actors.writer,row.id,{document,revision:1}));
 console.log(JSON.stringify({result:'PASS · REAL LOCAL SUPABASE',articleId:row.id,slug:row.slug,checks:['Auth y perfiles','Storage privado y público por referencia publicada','RLS directo de borradores y publicación','Persistencia estructurada y reapertura','Cuatro transiciones','Snapshot público aislado de revisión','Conflicto de versión']},null,2));
}
main().catch(error=>{console.error('Prueba REAL local falló:',error.message);process.exitCode=1;});
