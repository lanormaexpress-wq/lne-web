'use strict';
const assert=require('node:assert/strict');
const express=require('express');
const crypto=require('node:crypto');
const sharp=require('sharp');
const catalog=require('../admin-permission-catalog');
const C=require('../noticias/content');
const { buildEditableDocx }=require('../lib/legal-converter/docx_exporter');
const rows=new Map(),publications=new Map();
const owner=crypto.randomUUID(),writer=crypto.randomUUID(),reviewer=crypto.randomUUID();
const imagePath = owner+'/'+crypto.randomUUID()+'.png';
let originalImage;
const users={owner:{id:owner,app_metadata:{role:'owner'},admin_permissions:{}},writer:{id:writer,app_metadata:{role:'editor'},admin_permissions:catalog.preset('writer')},reviewer:{id:reviewer,app_metadata:{role:'editor'},admin_permissions:catalog.preset('reviewer')}};
const pool={connect:async()=>({...pool,release(){}}),async query(sql,args=[]){
 let result=[];
 if(/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql))return {rows:[],rowCount:0};
 if(sql.includes('pg_advisory_xact_lock'))return {rows:[],rowCount:0};
 if(sql.includes('INSERT INTO')&&sql.includes('.news_articles')){
  const row={id:crypto.randomUUID(),document:args[0],slug:args[1],author_id:args[2],revision:1,state:args[3],published_at:args[3]==='publicado'?new Date().toISOString():null};rows.set(row.id,row);result=[row];
 }else if(sql.includes('SELECT * FROM')&&sql.includes('.news_articles WHERE id=')){result=rows.has(args[0])?[rows.get(args[0])]:[];
 }else if(sql.includes('UPDATE')&&sql.includes('.news_articles')){
  const r=rows.get(args[0]);
  if(sql.includes('document=$2')){Object.assign(r,{document:args[1],slug:args[2],state:args[3]});if(r.state==='publicado')r.published_at ||= new Date().toISOString();}
  else {r.state=args[1];if(r.state==='publicado')r.published_at ||= new Date().toISOString();}
  r.revision++;result=[r];
 }else if(sql.includes('INSERT INTO')&&sql.includes('.news_publications')){publications.set(args[0],{article_id:args[0],slug:args[1],document:args[2],revision:args[3],published_at:args[4]});
 }else if(sql.includes('SELECT * FROM')&&sql.includes('.news_publications WHERE slug=')){result=[...publications.values()].filter(r=>r.slug===args[0]);
 }else if(sql.includes('SELECT publication.*')){
  result=[...publications.values()].filter(r=>rows.get(r.article_id)?.document.previous_slugs?.includes(args[0]));
 }else if(sql.includes('id IS DISTINCT FROM')){
  result=[...rows.values()].filter(r=>r.id!==args[1] && (r.slug===args[0] || r.document.previous_slugs?.includes(args[0])));
 }else if(sql.includes('json_agg(entry')&&sql.includes('.news_publications')) {
  const ordered = [...publications.values()].sort((a,b) => b.published_at.localeCompare(a.published_at) || b.article_id.localeCompare(a.article_id));
  result=[{total:ordered.length,articles:ordered.slice(args[3],args[3]+args[2])}];
 }else if(sql.includes('.news_assets WHERE path=ANY')){
  result=args[0].includes(imagePath)?[{path:imagePath}]:[];
 }else if(sql.includes('.news_assets a WHERE path=')){
  if (args[0] === imagePath && [...publications.values()].some(row => row.document.cover?.path === imagePath)) {
   return {rows:[{mime:'image/png',content:args[1] ? null : originalImage}],rowCount:1};
  }
 }else throw Error('Unhandled fixture SQL: '+sql);
 return {rows:structuredClone(result),rowCount:result.length};
}};
const app=express();app.use(express.json());
app.use('/api/news',require('../lib/news/native.cjs')({pool,requireAdmin(req,res,next){const u=users[req.get('authorization')];if(!u)return res.status(401).json({error:'Sesión requerida.'});req.adminUser=u;next();}}).router);
const server=app.listen(0,'127.0.0.1',async()=>{
 const base='http://127.0.0.1:'+server.address().port+'/api/news';
 const call=async(path,actor,method='GET',body)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(actor?{Authorization:actor}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{
  assert.equal((await call('/admin/articles')).status,401);
  const word = buildEditableDocx([
   {type:'title',text:'El REINFO llega a su recta final y la Ley MAPE abre un nuevo escenario'},
   {type:'paragraph',text:'Párrafo de desarrollo.'},
   {type:'table',rows:[['Antes','Después'],['Plazo','Nuevo régimen']]}
  ]);
  const uploaded=await fetch(base+'/admin/import-docx',{method:'POST',headers:{
   Authorization:'owner','Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },body:word});
  assert.equal(uploaded.status,200);
  const imported=(await uploaded.json()).document;
  assert.equal(imported.publication_date,C.todayInLima());
  assert.equal(imported.slug,'reinfo-llega-recta-final-ley-mape');
  assert.equal(imported.content[1].rows[0][1][0].text,'Nuevo régimen');
  imported.content[0].runs[0].scale=113;
  assert.equal(C.validate(imported).content[0].runs[0].scale,113);
  originalImage = await sharp({create:{width:1800,height:900,channels:3,background:'#152236'}}).png().toBuffer();
  const doc={version:1,title:'Noticia de prueba aislada',slug:'noticia-aislada',category:C.categories[0],summary:'Resumen',content:[],sources:[]};
  let r=await call('/admin/articles','writer','POST',{document:doc,state:'revision'});assert.equal(r.status,201);assert.equal(r.data.state,'revision');const id=r.data.id;
  assert.equal((await call('/public')).data.total,0,'Drafts must not be public');
  r=await call('/admin/articles/'+id,'writer','PATCH',{document:{...doc,title:'Modificada'},revision:1});assert.equal(r.status,200);assert.equal(r.data.id,id);assert.equal(r.data.state,'revision');assert.equal(rows.size,1);
  assert.equal((await call('/admin/articles/'+id,'writer','PATCH',{document:doc,revision:1})).status,409,'Stale/duplicate write rejected');
  assert.equal((await call('/admin/articles/'+id+'/state','writer','POST',{state:'publicado',revision:2})).status,403);
  r=await call('/admin/articles/'+id,'reviewer','PATCH',{document:{...doc,title:'Corregida'},state:'publicado',revision:2});assert.equal(r.status,200);assert.equal(publications.size,1);
  assert.equal((await call('/public/noticia-aislada')).data.document.title,'Corregida');
  r=await call('/admin/articles/'+id,'reviewer','PATCH',{document:{...doc,title:'Actualizada'},revision:r.data.revision,state:'publicado'});assert.equal(r.status,200);assert.equal(publications.size,1);assert.equal(rows.size,1);
  assert.equal((await call('/public/noticia-aislada')).data.document.title,'Actualizada');
  const original = r.data;
  for (const slug of ['noticia-corta','noticia-final','noticia-aislada']) {
   r=await call('/admin/articles/'+id,'reviewer','PATCH',{document:{...doc,slug},revision:r.data.revision,state:'publicado'});
   assert.equal(r.status,200);
   assert.equal(r.data.published_at,original.published_at);
   const publicRow=(await call('/public/noticia-aislada')).data;
   assert.equal(publicRow.slug,slug);
   assert.equal(publicRow.document.previous_slugs,undefined);
  }
  assert.equal((await call('/public/noticia-corta')).data.slug,'noticia-aislada');
  assert.equal((await call('/admin/articles','owner','POST',{document:{...doc,slug:'noticia-final'}})).status,409);
  const other=await call('/admin/articles','owner','POST',{document:{...doc,slug:'otra-noticia'}});
  assert.equal((await call('/admin/articles/'+other.data.id,'writer','PATCH',{document:doc,revision:1})).status,403,'Writer cannot modify another author');
  assert.equal((await call('/admin/articles/'+id,'writer','DELETE')).status,403);
  const mediaUrl = base+'/media/'+imagePath+'?web=1';
  const shareUrl = base+'/media/'+imagePath+'?share=1';
  assert.equal((await fetch(mediaUrl)).status,401);
  assert.equal((await fetch(shareUrl)).status,404);
  const direct=await call('/admin/articles','owner','POST',{document:{...doc,slug:'publicacion-directa',reading_minutes:5,cover:{path:imagePath}},state:'publicado'});
  assert.equal(direct.status,201);assert.equal(direct.data.revision,1);assert.equal(direct.data.state,'publicado');
  assert.equal((await call('/admin/articles','owner','POST',{document:{...doc,slug:'sin-categoria',category:''},state:'publicado'})).status,400);
  const front = (await call('/public?view=cards&size=7')).data;
  assert.deepEqual(front.articles.map(entry => entry.document.slug), ['publicacion-directa','noticia-aislada']);
  assert.equal(front.articles[0].document.reading_minutes,5);
  assert.equal(front.articles[1].document.reading_minutes,1);
  assert.deepEqual(C.validate(front.articles[0].document).content,[]);
  const archive = (await call('/public?view=cards&size=1&skipFeatured=1')).data;
  assert.equal(archive.total,1);
  assert.equal(archive.articles[0].document.slug,'noticia-aislada');
  for (let attempt=0; attempt<2; attempt++) {
   const image = await fetch(mediaUrl);
   assert.equal(image.headers.get('content-type'),'image/webp');
   assert.match(image.headers.get('cache-control'),/private, max-age=60/);
   const bytes = Buffer.from(await image.arrayBuffer());
   assert.ok(bytes.length < originalImage.length);
   assert.equal((await sharp(bytes).metadata()).width,1600);
  }
  const shared = await fetch(shareUrl);
  assert.equal(shared.headers.get('content-type'),'image/jpeg');
  const sharedImage = await sharp(Buffer.from(await shared.arrayBuffer())).metadata();
  assert.equal(sharedImage.width,1200);
  assert.equal(sharedImage.height,600);
  publications.delete(direct.data.id);
  assert.equal((await fetch(shareUrl)).status,404);
  assert.equal((await fetch(mediaUrl)).status,401);
  console.log('PASS Noticias: envío directo a revisión, publicación y edición en una operación, permisos y versión única.');
 }catch(e){console.error(e);process.exitCode=1;}finally{server.close();}
});
