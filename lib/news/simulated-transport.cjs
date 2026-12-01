'use strict';
// In-process transport shared by tests and the explicitly guarded local demo.
// No network calls, SDKs, database connections or real credentials.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const assert=require('node:assert/strict'),catalog=require('../../admin-permission-catalog');
const C=require('../../noticias/content');
const ids={owner:'11111111-1111-4111-8111-111111111111',writer:'22222222-2222-4222-8222-222222222222',reviewer:'33333333-3333-4333-8333-333333333333',visitor:'44444444-4444-4444-8444-444444444444'};
function createSimulatedTransport({seed=true,accounts=null,onMutation=()=>{},key='test-anon'}={}){
 const rows=new Map(),publications=new Map(),assets=new Map(),objects=new Map(),trace=[];
 const png=fs.readFileSync(path.join(__dirname,'..','..','assets','imagenes','fondo-poster.png'));
 const users=Object.fromEntries(Object.entries(ids).filter(([name])=>!accounts||accounts[name]).map(([name,id])=>[accounts?.[name]?.token || name+'-token',{id,email:accounts?.[name]?.email || name+'@test.local',app_metadata:{role:name==='owner'?'owner':name==='visitor'?'reader':'editor'}}]));
 const imagePath=ids.owner+'/'+randomUUID()+'.png';assets.set(imagePath,{path:imagePath,owner_id:ids.owner,mime:'image/png',size:png.length});objects.set(imagePath,{bytes:png,mime:'image/png'});
 const categories=['Justicia digital','Derecho laboral','Consumidor','Gestión pública','Derecho constitucional','Derecho tributario','Contratación pública'];
 const document=(title,slug,category='Justicia digital')=>({version:1,title,slug,subtitle:'Subtítulo editorial de una prueba automatizada',summary:'Resumen de prueba del módulo de Noticias. Datos exclusivos de la suite automatizada.',category,author_name:'Equipo de pruebas',introduction:'Introducción de una noticia exclusiva para verificar el módulo en un entorno de pruebas.',impact:'Impacto práctico de ejemplo, sin efectos jurídicos reales.',cover:{path:imagePath,alt:'Portada de prueba',caption:'Imagen usada por la suite de pruebas',x:50,y:50},content:[{type:'heading',runs:[{text:'Contexto de la noticia'}]},{type:'paragraph',runs:[{text:'Texto con '},{text:'énfasis',bold:true},{text:' y un '},{text:'enlace',href:'https://example.org/fuente'}]},{type:'list',ordered:false,items:[[{text:'Primer punto'}],[{text:'Segundo punto'}]]}],sources:[{label:'Referencia de prueba',url:'https://example.org/fuente'}]});
 if(seed)for(let i=0;i<15;i++){const cat=categories[i%categories.length],id=randomUUID(),doc=document('Noticia de prueba '+(i+1),'noticia-de-prueba-'+(i+1),cat),date=new Date(Date.now()-i*86400000).toISOString(),row={id,document:doc,title:doc.title,slug:doc.slug,category:doc.category,author_id:ids.owner,state:'publicado',revision:4,created_at:date,updated_at:date,published_at:date};rows.set(id,row);publications.set(id,{article_id:id,document:structuredClone(doc),slug:doc.slug,title:doc.title,category:doc.category,revision:4,asset_paths:C.paths(doc),published_at:date});}
 const response=(data,status=200,headers={})=>new Response(status===204?null:JSON.stringify(data),{status,headers:{'Content-Type':'application/json',...headers}});
 async function handle(raw,options={}){
  const url=new URL(raw);assert.equal(url.origin,'http://127.0.0.1:55431','Test must never reach a remote origin');
  const method=options.method||'GET',token=(options.headers.Authorization||'').replace('Bearer ',''),user=users[token],name=Object.keys(ids).find(key=>ids[key]===user?.id),query=url.searchParams;
  trace.push({path:url.pathname,method});if(trace.length>1000)trace.shift();
  const body=options.body&&typeof options.body==='string'?JSON.parse(options.body):options.body;
  if(url.pathname==='/auth/v1/token'){
   const account=Object.keys(ids).find(name=>accounts ? accounts[name] && (query.get('grant_type')==='refresh_token' ? body?.refresh_token===accounts[name].refreshToken : body?.email===accounts[name].email&&body.password===accounts[name].password) : body?.email===name+'@test.local'&&body.password==='test-only-password');
   const access=accounts?.[account]?.token || account+'-token',refresh=accounts?.[account]?.refreshToken || account+'-refresh';
   return account&&users[access]?response({access_token:access,refresh_token:refresh,user:users[access]}):response({error:'invalid'},400);
  }
  if(url.pathname==='/auth/v1/user')return user?response(user):response({},401);
  if(url.pathname==='/auth/v1/logout')return response(null,204);
  if(url.pathname.startsWith('/storage/v1/object/')){
   const prefix='/storage/v1/object/authenticated/news-images/';
   if(url.pathname.startsWith(prefix)){const p=url.pathname.slice(prefix.length),object=objects.get(p),visible=Boolean(user&&name!=='visitor')||[...publications.values()].some(row=>row.asset_paths.includes(p));return object&&visible?new Response(object.bytes || fs.readFileSync(object.file),{status:200,headers:{'Content-Type':object.mime}}):response({},403);}
   if(method==='POST'&&user&&name!=='visitor'){const p=url.pathname.split('/news-images/')[1];objects.set(p,{bytes:Buffer.from(options.body),mime:options.headers['Content-Type']});return response({Key:p});}
   if(method==='DELETE'&&user){for(const p of body?.prefixes || []){if(p.startsWith(user.id+'/')&&![...publications.values()].some(row=>row.asset_paths.includes(p)))objects.delete(p);}return response({});}
   return response({},403);
  }
  const table=url.pathname.split('/').pop();
  if(table==='admin_user_permissions')return response([{user_id:user.id,profile:name,permissions:catalog.preset(name)}]);
  if(table==='news_assets'){
   if(!user)return response({},403);
   if(method==='POST'){assets.set(body.path,body);return response(null,204);}
   return response([...assets.values()].filter(row=>!query.has('path')||row.path===query.get('path').slice(3)));
  }
  if(table==='news_articles'&&!user)return response({},403);
  if(table==='news_publications'&&method==='DELETE'){
   if(query.has('article_id'))publications.delete(query.get('article_id').slice(3));
   return response(null,204);
  }
  const store=table==='news_publications'?publications:rows;
  if(method==='POST'&&table==='news_articles'){
   const id=randomUUID(),now=new Date().toISOString(),row={...body,id,title:body.document.title,slug:body.document.slug,category:body.document.category,revision:1,created_at:now,updated_at:now,published_at:null};
   if([...rows.values()].some(row=>row.slug===body.document.slug))return response({code:'23505'},409);
   row.history=[{ revision:1, state:row.state, at:now, action:'Creación del borrador' }];
   rows.set(id,row);return response([structuredClone(row)]);
  }
  let values=[...store.values()];
  if(table==='news_articles'&&query.get('select')?.includes('news_publications!inner()')) {
   values=values.filter(row=>publications.has(row.id));
  }
  for(const key of ['id','slug','state','revision'])if(query.has(key))values=values.filter(row=>String(row[key])===query.get(key).slice(3));
  const category=query.get('document->>category') || query.get('category');
  if(category) values=values.filter(row=>(row.category||row.document?.category||'')===category.slice(3));
  if(query.has('or')){
   const filters=[...query.get('or').matchAll(/(?:document->>)?(title|summary|category|introduction)\.ilike\.\*([^*]*)\*/g)];
   values=values.filter(row=>filters.some(([,field,term])=>String(row.document?.[field] || '').toLowerCase().includes(term.toLowerCase())));
  }
  if(query.has('title')){const term=decodeURIComponent(query.get('title').replace(/^ilike\.\*|\*$/g,'')).toLowerCase();values=values.filter(row=>(row.title||'').toLowerCase().includes(term)||(row.document?.summary||'').toLowerCase().includes(term)||(row.document?.introduction||'').toLowerCase().includes(term));}
  if(method==='PATCH'){
   if(!values.length)return response([]);
   const row=values[0],previous=row.state;
   if(body.document && [...rows.values()].some(other=>other.id!==row.id && other.slug===body.document.slug)) return response({code:'23505'},409);
   row.history ||= [{ revision:row.revision, state:row.state, at:row.updated_at }];
   Object.assign(row,body);row.revision++;row.updated_at=new Date().toISOString();row.title=row.document.title;row.slug=row.document.slug;row.category=row.document.category;
   row.history.push({ revision:row.revision, state:row.state, at:row.updated_at, action:body.document ? 'Edición guardada' : 'Cambio de estado' });
   if(['archivado','papelera','despublicado'].includes(row.state)) publications.delete(row.id);
   if(row.state==='publicado'&&(['aprobado','despublicado'].includes(previous)||(previous==='publicado'&&body.document))){
    row.published_at=row.published_at||new Date().toISOString();
    publications.set(row.id,{article_id:row.id,slug:row.slug,title:row.title,category:row.category,document:structuredClone(row.document),revision:row.revision,asset_paths:C.paths(row.document),published_at:row.published_at});
   }
   return response([structuredClone(row)]);
  }
  if(table==='news_articles'&&method==='DELETE'){
   if(name!=='owner') return response({},403);
   const deleted=values.filter(row=>row.state==='papelera' && query.has('id'));
   for(const row of deleted){rows.delete(row.id);publications.delete(row.id);}
   return response(structuredClone(deleted));
  }
  values.sort((a,b)=>String(b[table==='news_publications'?'published_at':'updated_at']).localeCompare(String(a[table==='news_publications'?'published_at':'updated_at'])));
  const total=values.length,offset=Number(query.get('offset')||0),limit=Number(query.get('limit')||1000);
  const page=values.slice(offset,offset+limit);
  const projection=query.get('select')==='slug,category:document->>category'
   ? page.map(row=>({ slug:row.slug, category:row.document?.category }))
   : page;
  return response(structuredClone(projection),200,{'Content-Range':`${offset}-${Math.min(offset+limit,total)-1}/${total}`});
 }
 let queue=Promise.resolve();
 async function fetchImpl(raw,options={}){
  const mutation=!['GET','HEAD'].includes(options.method||'GET')&&/^\/(?:rest|storage)\//.test(new URL(raw).pathname);
  if(!mutation)return handle(raw,options);
  const task=queue.catch(()=>{}).then(async()=>{
   const backup={rows:structuredClone([...rows]),publications:structuredClone([...publications]),assets:structuredClone([...assets]),objects:new Map(objects)};
   try{const result=await handle(raw,options);if(result.ok)onMutation({rows,publications,assets,objects});return result;}
   catch(error){for(const name of ['rows','publications','assets']){const target={rows,publications,assets}[name];target.clear();for(const [id,value]of backup[name])target.set(id,value);}objects.clear();for(const [id,value]of backup.objects)objects.set(id,value);throw error;}
  });queue=task;return task;
 }
 return {fetchImpl,config:{url:'http://127.0.0.1:55431',key},rows,publications,assets,objects,trace,document,ids,png};
}
module.exports={createSimulatedTransport};
