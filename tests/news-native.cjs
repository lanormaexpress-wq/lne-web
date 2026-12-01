'use strict';
const assert=require('node:assert/strict');
const express=require('express');
const crypto=require('node:crypto');
const catalog=require('../admin-permission-catalog');
const C=require('../noticias/content');
const rows=new Map(),publications=new Map();
const owner=crypto.randomUUID(),writer=crypto.randomUUID(),reviewer=crypto.randomUUID();
const users={owner:{id:owner,app_metadata:{role:'owner'},admin_permissions:{}},writer:{id:writer,app_metadata:{role:'editor'},admin_permissions:catalog.preset('writer')},reviewer:{id:reviewer,app_metadata:{role:'editor'},admin_permissions:catalog.preset('reviewer')}};
const pool={connect:async()=>({...pool,release(){}}),async query(sql,args=[]){
 let result=[];
 if(/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql))return {rows:[],rowCount:0};
 if(sql.includes('INSERT INTO')&&sql.includes('.news_articles')){
  const row={id:crypto.randomUUID(),document:args[0],slug:args[1],author_id:args[2],revision:1,state:'borrador',published_at:null};rows.set(row.id,row);result=[row];
 }else if(sql.includes('SELECT * FROM')&&sql.includes('.news_articles WHERE id=')){result=rows.has(args[0])?[rows.get(args[0])]:[];
 }else if(sql.includes('UPDATE')&&sql.includes('.news_articles')){
  const r=rows.get(args[0]);
  if(sql.includes('document=$2'))Object.assign(r,{document:args[1],slug:args[2],state:args[3]});
  else {r.state=args[1];if(r.state==='publicado')r.published_at ||= new Date().toISOString();}
  r.revision++;result=[r];
 }else if(sql.includes('INSERT INTO')&&sql.includes('.news_publications')){publications.set(args[0],{article_id:args[0],slug:args[1],document:args[2],revision:args[3],published_at:args[4]});
 }else if(sql.includes('SELECT * FROM')&&sql.includes('.news_publications WHERE slug=')){result=[...publications.values()].filter(r=>r.slug===args[0]);
 }else if(sql.includes('SELECT * FROM')&&sql.includes('.news_publications WHERE')){result=[...publications.values()];
 }else if(sql.includes('SELECT count(*) FROM')&&sql.includes('.news_publications')){result=[{count:publications.size}];
 }else throw Error('Unhandled fixture SQL: '+sql);
 return {rows:structuredClone(result),rowCount:result.length};
}};
const app=express();app.use(express.json());
app.use('/api/news',require('../lib/news/native.cjs')({pool,requireAdmin(req,res,next){const u=users[req.get('authorization')];if(!u)return res.status(401).json({error:'Sesión requerida.'});req.adminUser=u;next();}}));
const server=app.listen(0,'127.0.0.1',async()=>{
 const base='http://127.0.0.1:'+server.address().port+'/api/news';
 const call=async(path,actor,method='GET',body)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(actor?{Authorization:actor}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{
  assert.equal((await call('/admin/articles')).status,401);
  const doc={version:1,title:'Noticia de prueba aislada',slug:'noticia-aislada',category:C.categories[0],summary:'Resumen',introduction:'Introducción',content:[{type:'paragraph',runs:[{text:'Contenido de la noticia.'}]}],sources:[{label:'Fuente oficial',url:'https://example.com/fuente'}]};
  let r=await call('/admin/articles','writer','POST',{document:doc});assert.equal(r.status,201);const id=r.data.id;
  assert.equal((await call('/public')).data.total,0,'Drafts must not be public');
  r=await call('/admin/articles/'+id,'writer','PATCH',{document:{...doc,title:'Modificada'},revision:1});assert.equal(r.status,200);assert.equal(r.data.id,id);assert.equal(rows.size,1);
  assert.equal((await call('/admin/articles/'+id,'writer','PATCH',{document:doc,revision:1})).status,409,'Stale/duplicate write rejected');
  assert.equal((await call('/admin/articles/'+id+'/state','writer','POST',{state:'publicado',revision:2})).status,403);
  r=await call('/admin/articles/'+id+'/state','writer','POST',{state:'revision',revision:2});assert.equal(r.status,200);
  assert.equal((await call('/admin/articles/'+id+'/state','writer','POST',{state:'revision',revision:2})).status,409);
  r=await call('/admin/articles/'+id+'/state','reviewer','POST',{state:'aprobado',revision:3});assert.equal(r.status,200);
  r=await call('/admin/articles/'+id+'/state','reviewer','POST',{state:'publicado',revision:4});assert.equal(r.status,200);assert.equal(publications.size,1);
  assert.equal((await call('/public/noticia-aislada')).data.document.title,'Modificada');
  r=await call('/admin/articles/'+id,'reviewer','PATCH',{document:{...doc,title:'Actualizada'},revision:5,updatePublished:true});assert.equal(r.status,200);assert.equal(publications.size,1);assert.equal(rows.size,1);
  assert.equal((await call('/public/noticia-aislada')).data.document.title,'Actualizada');
  const other=await call('/admin/articles','owner','POST',{document:{...doc,slug:'otra-noticia'}});
  assert.equal((await call('/admin/articles/'+other.data.id,'writer','PATCH',{document:doc,revision:1})).status,403,'Writer cannot modify another author');
  assert.equal((await call('/admin/articles/'+id,'writer','DELETE')).status,403);
  console.log('PASS Noticias: authentication, role restrictions, draft privacy, same ID, revision conflicts, review/approval/publication and single snapshot update. In-memory fixtures only.');
 }catch(e){console.error(e);process.exitCode=1;}finally{server.close();}
});
