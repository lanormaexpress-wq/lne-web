'use strict';
// Never link/push to a remote project; no reset, database deletion or production variables.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),work=path.join(root,'dev','news-supabase');
function run(command,args,cwd=work,quiet=false){const r=spawnSync(command,args,{cwd,encoding:'utf8',windowsHide:true,timeout:600000});if(r.error||r.status!==0)throw Error(`${command} ${args[0]} no está disponible o falló. ${quiet?'Revisa el servicio local y su CLI.':(r.stderr||r.error?.message||'').slice(0,500)}`);if(!quiet&&r.stdout)console.log(r.stdout.trim());return r.stdout;}
try{
    // Check dependencies before creating any project directories.
    run('docker',['--version'],root,true);run('docker',['info','--format','{{.ServerVersion}}'],root,true);
    run('supabase',['--help'],root,true);run('supabase',['init','--help'],root,true);
    fs.mkdirSync(work,{recursive:true});
    const config=path.join(work,'supabase','config.toml');
    if(!fs.existsSync(config))run('supabase',['init']);
    // Refuse a linked checkout and make only the dedicated local port changes.
    if(fs.existsSync(path.join(work,'supabase','.temp','project-ref')))throw Error('El directorio de desarrollo está vinculado a un proyecto remoto. No se ejecutará.');
    let toml=fs.readFileSync(config,'utf8').replace(/^project_id\s*=.*$/m,'project_id = "lne-news-local"');
    const ports={api:55431,db:55432,studio:55433,inbucket:55434,'db.shadow':55430,'db.pooler':55439,analytics:55437};
    for(const [section,port] of Object.entries(ports)){const start=toml.indexOf('['+section+']');if(start<0)continue;const end=toml.indexOf('\n[',start+1),part=toml.slice(start,end<0?undefined:end);const changed=part.replace(/^port\s*=\s*\d+/m,'port = '+port);toml=toml.slice(0,start)+changed+(end<0?'':toml.slice(end));}
    // Local email accounts need explicit admin creation; no public signup.
    const auth=toml.indexOf('[auth]');if(auth>=0){const end=toml.indexOf('\n[',auth+1),part=toml.slice(auth,end<0?undefined:end).replace(/^enable_signup\s*=.*$/m,'enable_signup = false').replace(/^site_url\s*=.*$/m,'site_url = "http://127.0.0.1:3100"');toml=toml.slice(0,auth)+part+(end<0?'':toml.slice(end));}
    fs.writeFileSync(config,toml);
    const migrations=path.join(work,'supabase','migrations'),source=fs.readFileSync(path.join(root,'supabase','news-schema.sql'),'utf8');
    fs.mkdirSync(migrations,{recursive:true});
    const previous=fs.readdirSync(migrations).find(name=>name.endsWith('_news_editorial.sql'));
    if(previous){if(fs.readFileSync(path.join(migrations,previous),'utf8')!==source)throw Error('La migración local existente es diferente. Crea una nueva migración de evolución; no se sobrescribirá historia aplicada.');}
    else{run('supabase',['migration','new','--help'],work,true);run('supabase',['migration','new','news_editorial']);const file=fs.readdirSync(migrations).find(name=>name.endsWith('_news_editorial.sql'));if(!file)throw Error('La CLI no generó la migración.');fs.writeFileSync(path.join(migrations,file),source);}
    run('supabase',['start','--help'],work,true);run('supabase',['start'],work,true);
    run('supabase',['migration','up','--help'],work,true);run('supabase',['migration','up','--local']);
    run('supabase',['status','--help'],work,true);
    const status=JSON.parse(run('supabase',['status','-o','json'],work,true));
    if(!status.ANON_KEY||!status.SERVICE_ROLE_KEY)throw Error('La CLI no entregó ANON_KEY/SERVICE_ROLE_KEY locales; configura .env.news.local según .env.news.example, sin usar valores remotos.');
    fs.writeFileSync(path.join(root,'.env.news.local'),`NEWS_SUPABASE_URL=http://127.0.0.1:55431\nNEWS_SUPABASE_ANON_KEY=${status.ANON_KEY}\nNEWS_SUPABASE_SERVICE_ROLE_KEY=${status.SERVICE_ROLE_KEY}\n`,{mode:0o600});
    console.log('Supabase local preparado. Ejecuta npm run news:create-owner y después npm run dev:noticias. Conserva los volúmenes de Docker y .env.news.local.');
}catch(error){console.error(error.message);console.error('No se ha conectado con producción. Se requieren Docker en ejecución y Supabase CLI en PATH.');process.exitCode=1;}
