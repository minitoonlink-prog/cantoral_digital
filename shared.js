/* Repertorio sincronizado, sin credenciales guardadas en el dispositivo. */
(function(){
let dbPromise, syncing=null, memoryCursor=0;
const cacheMap=new Map();
function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('cantoral.compartido.v1',1);r.onupgradeneeded=()=>{r.result.createObjectStore('songs',{keyPath:'id'});r.result.createObjectStore('meta')};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});return dbPromise}
const request=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const done=t=>new Promise((res,rej)=>{t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)});
async function restore(){try{let d=await db(),t=d.transaction(['songs','meta'],'readonly');const [all,cursor]=await Promise.all([request(t.objectStore('songs').getAll()),request(t.objectStore('meta').get('cursor'))]);cacheMap.clear();all.forEach(s=>cacheMap.set(s.id,s));memoryCursor=Number(cursor)||0;return true}catch{return false}}
async function storePage(page){const d=await db(),t=d.transaction(['songs','meta'],'readwrite'),a=t.objectStore('songs'),end=done(t);for(const s of page.songs)s.deleted?a.delete(s.id):a.put(s);t.objectStore('meta').put(page.cursor,'cursor');await end}
async function api(path,data){const opt={cache:'no-store',credentials:'same-origin'};if(data!==undefined)Object.assign(opt,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const r=await fetch('./api/'+path,opt);if(!r.headers.get('Content-Type')?.includes('application/json'))throw Error('No se pudo conectar al repertorio compartido.');const j=await r.json();if(!r.ok){const e=Error(j.error||'Error de conexión');e.status=r.status;throw e}return j}
async function sync(){
  if(syncing)return syncing;
  syncing=(async()=>{let changed=false,saved=true;for(let i=0;i<1000;i++){
    const page=await api('songs?since='+memoryCursor);if(!Array.isArray(page.songs)||!Number.isSafeInteger(page.cursor)||page.cursor<memoryCursor||(page.more&&page.cursor===memoryCursor))throw Error('Respuesta de sincronización inválida.');
    if(page.songs.length){try{await storePage(page)}catch{saved=false}for(const s of page.songs)s.deleted?cacheMap.delete(s.id):cacheMap.set(s.id,s);memoryCursor=page.cursor;changed=true}
    if(!page.more)return {changed,saved,songs:[...cacheMap.values()]};
  }throw Error('Repertorio muy grande. Vuelve a sincronizar.');})().finally(()=>syncing=null);return syncing
}
async function upsert(s){if(s.deleted)cacheMap.delete(s.id);else cacheMap.set(s.id,s);try{const d=await db(),t=d.transaction('songs','readwrite'),end=done(t),a=t.objectStore('songs');s.deleted?a.delete(s.id):a.put(s);await end;return true}catch{return false}}
window.Shared={restore,sync,api,upsert,list:()=>[...cacheMap.values()]};
})();
