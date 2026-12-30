import {readFile,writeFile,mkdir,cp,rm} from 'node:fs/promises';
const files={'index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8','music.js':'text/javascript; charset=utf-8','style.css':'text/css; charset=utf-8','sw.js':'text/javascript; charset=utf-8','manifest.webmanifest':'application/manifest+json','icon.svg':'image/svg+xml','icon-192.png':'image/png','icon-512.png':'image/png','shared.js':'text/javascript; charset=utf-8'};
const assets={};for(const [name,type] of Object.entries(files))assets['/'+name]={type,data:(await readFile(name)).toString('base64')};
await rm('dist',{recursive:true,force:true});await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js',await readFile('worker/index.mjs','utf8')+'\nconst assets='+JSON.stringify(assets)+';\nexport default {fetch(request,env){return handle(request,env,assets)}};\n');
await cp('.openai/hosting.json','dist/.openai/hosting.json');await cp('drizzle','dist/drizzle',{recursive:true});
