const CACHE='cantoral-v8';
const ASSETS=['./','./index.html?v=8','./?v=8','./style.css?v=8','./music.js?v=8','./app.js?v=8','./shared.js?v=8','./manifest.webmanifest?v=8','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cantoral-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin||new URL(e.request.url).pathname.startsWith('/api/'))return;
  if(e.request.mode==='navigate'){
    // Prefer the current HTML online; keep the matching bundled HTML offline.
    e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('navigation');return r}).catch(async()=>await (await caches.open(CACHE)).match('./index.html?v=8')||Response.error()));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request))||fetch(e.request)));
});
