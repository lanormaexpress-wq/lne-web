'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { PGlite } = require(process.env.LNE_NEWS_TEST_PGLITE_MODULE || '@electric-sql/pglite');
const createNews = require('../lib/news/dublyobase-router.cjs');
const ownerId = '11111111-1111-4111-8111-111111111111';
const writerId = '22222222-2222-4222-8222-222222222222';
const users = {
    owner: {id:ownerId,app_metadata:{role:'owner'}},
    writer: {id:writerId,app_metadata:{role:'editor'},admin_permissions:{news_access:true,news_create:true,news_edit:true,news_submit:true}}
};
function authenticate(req,res,next) {
    req.adminUser = users[req.get('Authorization')?.slice(7)];
    if (!req.adminUser) return res.status(401).json({error:'Sesión requerida.'});
    next();
}
async function run() {
    const db = new PGlite();
    await db.exec('CREATE ROLE lne_admin_runtime; CREATE SCHEMA lne_operational_20261111; GRANT USAGE ON SCHEMA lne_operational_20261111 TO lne_admin_runtime;');
    const migration = fs.readFileSync(path.join(__dirname,'../migration/dublyobase-news.sql'),'utf8');
    await db.exec(migration);
    await db.exec(migration);
    await db.exec('SET ROLE lne_admin_runtime;');
    const pool = {query:db.query.bind(db),connect:async () => ({ query:db.query.bind(db),release() {} })};
    const app = express();
    app.use(express.json());
    const {router,privateMedia} = createNews({pool,requireAdmin:authenticate,authorizePage:authenticate});
    app.use('/api/news',router);
    app.use('/admin/noticias/media',privateMedia);
    const server = app.listen(0,'127.0.0.1');
    try {
        await new Promise(resolve=>server.once('listening',resolve));
        const base = 'http://127.0.0.1:' + server.address().port;
        async function request(url,{method='GET',role,body,type='application/json',status=200} = {}) {
            const response = await fetch(base+url,{method,headers:{
                ...(role ? {Authorization:'Bearer '+role} : {}),
                ...(body ? {'Content-Type':type} : {})
            },body:body && (type === 'application/json' ? JSON.stringify(body) : body)});
            const data = response.headers.get('content-type')?.startsWith('image/')
                ? Buffer.from(await response.arrayBuffer()) : await response.json();
            assert.equal(response.status,status,JSON.stringify(data).slice(0,300));
            return data;
        }
        const api = (route,params) => request('/api/news'+route,params);
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64');
        const image = await api('/admin/images',{method:'POST',role:'writer',body:png,type:'image/png',status:201});
        const doc = {version:1,title:'Prueba editorial Dublyobase',slug:'prueba-editorial-dublyobase',category:'Penal',
            summary:'Resumen.',introduction:'Introducción.',cover:{path:image.path,alt:'Imagen de prueba'},
            content:[{type:'paragraph',runs:[{text:'Texto de prueba.'}]}],sources:[{label:'Referencia',url:'https://example.org/'}]};
        const created = await api('/admin/articles',{role:'writer',method:'POST',body:{document:doc},status:201});
        const endpoint = '/admin/articles/'+created.id;
        const publicDetail = '/public/'+doc.slug;
        const media = '/media/'+image.path;
        await api(publicDetail,{status:404});
        await api(media,{status:404});
        assert.deepEqual(await request('/admin/noticias/media/'+image.path,{role:'writer'}),png);
        await api(endpoint,{status:401});
        const change = (row,state,role,status=200) => api(endpoint+'/state',{method:'POST',role,body:{state,revision:row.revision},status});
        await change(created,'publicado','owner',409);
        const review = await change(created,'revision','writer');
        await change(review,'aprobado','writer',403);
        const approved = await change(review,'aprobado','owner');
        const published = await change(approved,'publicado','owner');
        assert.equal((await api(publicDetail)).document.title,doc.title);
        assert.deepEqual(await api(media),png);
        assert.equal((await api('/public?size=6&category=Penal&q=editorial')).total,1);
        assert.equal((await api('/public?navigation=1')).latest,doc.slug);
        assert.equal((await api('/admin/articles?state=activas',{role:'owner'})).total,1);
        assert.equal((await api('/admin/stats',{role:'owner'})).publicado,1);
        await api(endpoint,{role:'writer',method:'PATCH',body:{document:doc,revision:created.revision},status:409});
        const changed = await api(endpoint,{role:'owner',method:'PATCH',body:{
            revision:published.revision,updatePublished:true,document:{...doc,title:'Título actualizado'}
        }});
        assert.equal((await api(publicDetail)).document.title,'Título actualizado');
        await change(changed,'papelera','owner');
        await api(publicDetail,{status:404});
        await api(media,{status:404});
        assert.equal((await api('/public')).total,0);
    } finally {
        server.closeAllConnections();
        await new Promise(resolve=>server.close(resolve));
        await db.close();
    }
    console.log('Noticias en PostgreSQL: permisos, imágenes, revisiones, publicación, actualización y retirada verificados.');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
