'use strict';
const { spawnSync } = require('node:child_process');
const { loadConfig } = require('../lib/news/config.cjs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
async function doctor() {
    for(const [name,args] of [['docker',['--version']],['docker',['info','--format','{{.ServerVersion}}']],['supabase',['--version']]]) {
        const result=spawnSync(name,args,{encoding:'utf8',windowsHide:true,timeout:15000});
        console.log(`${name} ${args[0]}: ${result.error || result.status !== 0 ? 'NO DISPONIBLE' : result.stdout.trim()}`);
    }
    try { const config=loadConfig(root);console.log('Destino permitido:',config.url);console.log('Clave local configurada:',Boolean(config.key));
        if(config.key){const response=await fetch(config.url+'/auth/v1/health',{headers:{apikey:config.key},redirect:'error',signal:AbortSignal.timeout(3000)});console.log('Supabase Auth local:',response.status);}
    } catch(error){console.log('Diagnóstico:',error.message);process.exitCode=1;}
    console.log('No se inspeccionaron ni usaron credenciales de producción.');
}
doctor();
