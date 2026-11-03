'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomBytes}=require('node:crypto');
const {loadConfig,assertLocal}=require('../lib/news/config.cjs');
async function main(){
 const root=path.resolve(__dirname,'..'),config=loadConfig(root);assertLocal(config);
 if(!config.serviceKey)throw Error('Falta la clave de servicio de Supabase LOCAL en .env.news.local. Ejecuta news:setup.');
 const file=path.join(root,'.news-local-credentials.json');if(fs.existsSync(file))throw Error('Ya existe .news-local-credentials.json. No se recreará ni cambiará la cuenta existente.');
 const email='noticias.owner@lne.local',password=randomBytes(24).toString('base64url');
 const response=await fetch(config.url+'/auth/v1/admin/users',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:config.serviceKey,Authorization:'Bearer '+config.serviceKey,'Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true,app_metadata:{role:'owner'},user_metadata:{name:'Equipo editorial local'}})});
 if(!response.ok)throw Error('No se pudo crear la cuenta local. Comprueba Auth; no se cambiarán usuarios existentes.');
 fs.writeFileSync(file,JSON.stringify({email,password,environment:'Supabase local · Noticias'},null,2),{mode:0o600});
 console.log('Cuenta local creada. Lee el correo y la contraseña en .news-local-credentials.json (privado e ignorado por Git). Acceso: http://127.0.0.1:3100/admin/noticias');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
