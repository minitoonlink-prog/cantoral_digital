const MOMENTS=['Entrada','Piedad','Gloria','Aleluya','Ofertorio','Santo','Cordero','Comunión','Salida','Adoración'];
const MASS_MOMENTS=MOMENTS.filter(m=>m!=='Adoración');
const SEASONS=['Adviento','Navidad','Cuaresma','Triduo Pascual','Pascua','Tiempo Ordinario'];
const KEYS=new Set('C C# Db D D# Eb E F F# Gb G G# Ab A A# Bb B'.split(' ').flatMap(k=>[k,k+'m']));
const encoder=new TextEncoder(), COOKIE='cantoral_editor', TTL=86400;
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const error=(message,status=400)=>json({error:message},status);
const hex=a=>Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('');
async function hash(v){return hex(await crypto.subtle.digest('SHA-256',encoder.encode(v)))}
function same(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
async function signature(value,key){const k=await crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,encoder.encode(value)))}
async function authorized(req,env){if(!env.CANTORAL_SESSION_KEY)return false;const v=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);if(!v)return false;const p=v.split('.');if(p.length!==3||!/^\d+$/.test(p[0])||!/^[-\da-f]{36}$/.test(p[1])||Number(p[0])<=Math.floor(Date.now()/1000))return false;return same(p[2],await signature(p[0]+'.'+p[1],env.CANTORAL_SESSION_KEY))}
const setCookie=(v,max=TTL)=>COOKIE+'='+v+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+max;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function valid(s){return s&&UUID.test(s.id)&&typeof s.title==='string'&&s.title.trim().length>0&&s.title.trim().length<=120&&MOMENTS.includes(s.moment)&&KEYS.has(s.key)&&typeof s.body==='string'&&s.body.trim().length>0&&s.body.length<=30000&&Array.isArray(s.seasons)&&s.seasons.length<=6&&s.seasons.every(v=>SEASONS.includes(v))}
function row(r){return r.deleted?{id:r.id,deleted:true,version:r.version}:{id:r.id,title:r.title,moment:r.moment,key:r.song_key,body:r.body,seasons:JSON.parse(r.seasons),version:r.version};}
async function getBody(req){if(!(req.headers.get('Content-Type')||'').startsWith('application/json'))throw Error('JSON requerido');const t=await req.text();if(t.length>100000)throw Error('Solicitud demasiado grande');return JSON.parse(t)}

async function massPlan(db){
  const list=await db.prepare(`SELECT p.version,e.key AS moment,s.id AS song_id FROM mass_plan p LEFT JOIN json_each(p.slots) e ON 1=1 LEFT JOIN songs s ON s.id=e.value AND (s.moment=e.key OR (e.key IN ('Entrada','Comunión','Salida') AND s.moment IN ('Entrada','Comunión','Salida','Adoración'))) AND s.deleted=0 WHERE p.id=1`).all();
  const rows=list.results||[];
  return {version:rows[0]?.version||0,slots:Object.fromEntries(rows.filter(x=>x.song_id).map(x=>[x.moment,x.song_id]))};
}
function validMassPlan(data){
  return !!data&&Number.isSafeInteger(data.version)&&data.version>=0&&data.slots&&typeof data.slots==='object'&&!Array.isArray(data.slots)&&Object.entries(data.slots).every(([moment,id])=>MASS_MOMENTS.includes(moment)&&typeof id==='string'&&UUID.test(id));
}
// Validate each referenced song as part of the same atomic write as the version check.
const MASS_SLOTS_EXIST=`NOT EXISTS (SELECT 1 FROM json_each(?) e LEFT JOIN songs s ON s.id=e.value AND (s.moment=e.key OR (e.key IN ('Entrada','Comunión','Salida') AND s.moment IN ('Entrada','Comunión','Salida','Adoración'))) AND s.deleted=0 WHERE s.id IS NULL)`;
async function api(req,env,url){
  const path=url.pathname,method=req.method;
  if(method!=='GET'&&req.headers.get('Origin')!==url.origin)return error('Origen no permitido.',403);
  if(path==='/api/session'&&method==='GET')return json({editor:await authorized(req,env)});
  if(path==='/api/login'&&method==='POST'){
    if(!env.CANTORAL_EDITOR_CODE||!env.CANTORAL_SESSION_KEY)return error('Acceso de edición no configurado.',503);
    let data;try{data=await getBody(req)}catch{return error('Solicitud inválida.')}
    if(typeof data.code!=='string'||data.code.length>100||!same(await hash(data.code.trim()),await hash(env.CANTORAL_EDITOR_CODE)))return error('Clave incorrecta.',401);
    const exp=Math.floor(Date.now()/1000)+TTL,v=exp+'.'+crypto.randomUUID(),sig=await signature(v,env.CANTORAL_SESSION_KEY);
    return json({editor:true},200,{'Set-Cookie':setCookie(v+'.'+sig)});
  }
  if(path==='/api/logout'&&method==='POST')return json({editor:false},200,{'Set-Cookie':setCookie('',0)});
  if(!env.DB)return error('Base de datos no disponible.',503);
  if(path==='/api/mass'&&method==='GET')return json({plan:await massPlan(env.DB)});
  if(path==='/api/mass'&&method==='POST'){
    if(!await authorized(req,env))return error('Acceso de encargado requerido.',401);
    let data;try{data=await getBody(req)}catch{return error('Solicitud inválida.')}
    if(!validMassPlan(data))return error('Revisa los momentos y canciones de la misa.');
    const slots=JSON.stringify(data.slots),v=data.version;
    const result=v===0
      ?await env.DB.prepare('INSERT INTO mass_plan(id,version,slots) SELECT 1,1,? WHERE '+MASS_SLOTS_EXIST+' ON CONFLICT(id) DO NOTHING').bind(slots,slots).run()
      :await env.DB.prepare('UPDATE mass_plan SET slots=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=1 AND version=? AND '+MASS_SLOTS_EXIST).bind(slots,v,slots).run();
    if(!result.meta?.changes){
      const current=await massPlan(env.DB);
      if(current.version!==v)return error('Otra persona cambió los cantos de misa. Actualiza y vuelve a seleccionar.',409);
      return error('Una canción ya no está publicada o no corresponde a ese momento.',400);
    }
    return json({plan:await massPlan(env.DB)});
  }
  if(path==='/api/songs'&&method==='GET'){
    const str=url.searchParams.get('since')||'0';if(!/^\d{1,16}$/.test(str)||!Number.isSafeInteger(Number(str)))return error('Cursor inválido.');
    const since=Number(str),list=await env.DB.prepare('SELECT c.revision, s.* FROM song_changes c JOIN songs s ON s.id=c.song_id WHERE c.revision>? ORDER BY c.revision LIMIT 200').bind(since).all();
    const a=list.results||[];return json({songs:a.map(row),cursor:a.length?Number(a[a.length-1].revision):since,more:a.length===200});
  }
  if(path==='/api/songs'&&method==='POST'){
    if(!await authorized(req,env))return error('Acceso de encargado requerido.',401);
    let s;try{s=await getBody(req)}catch{return error('Solicitud inválida.')}
    if(!valid(s))return error('Revisa nombre, momento, tono y letra.');
    const v=s.version??0;if(!Number.isSafeInteger(v)||v<0)return error('Versión inválida.');
    const params=[s.title.trim(),s.moment,s.key,s.body.trim(),JSON.stringify([...new Set(s.seasons)])];
    let result;
    if(v===0){
      result=await env.DB.prepare('INSERT INTO songs(id,title,moment,song_key,body,seasons) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(s.id,...params).run();
      if(!result.meta?.changes){const prior=await env.DB.prepare('SELECT * FROM songs WHERE id=?').bind(s.id).first();if(prior&&!prior.deleted&&prior.title===params[0]&&prior.moment===params[1]&&prior.song_key===params[2]&&prior.body===params[3]&&prior.seasons===params[4])return json({song:row(prior)});return error('Esta canción ya existe. Actualiza el repertorio.',409);}
    }else{
      result=await env.DB.prepare('UPDATE songs SET title=?,moment=?,song_key=?,body=?,seasons=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=? AND deleted=0').bind(...params,s.id,v).run();
      if(!result.meta?.changes)return error('La canción cambió en otro dispositivo. Actualiza y revisa antes de guardar.',409);
    }
    return json({song:row(await env.DB.prepare('SELECT * FROM songs WHERE id=?').bind(s.id).first())});
  }
  if(path==='/api/songs/delete'&&method==='POST'){
    if(!await authorized(req,env))return error('Acceso de encargado requerido.',401);
    let s;try{s=await getBody(req)}catch{return error('Solicitud inválida.')}
    if(!s||!UUID.test(s.id)||!Number.isSafeInteger(s.version)||s.version<1)return error('Solicitud inválida.');
    const res=await env.DB.prepare('UPDATE songs SET deleted=1,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=? AND deleted=0').bind(s.id,s.version).run();
    if(!res.meta?.changes)return error('La canción cambió. Actualiza el repertorio.',409);
    return json({ok:true});
  }
  return error('Ruta no encontrada.',404);
}
export async function handle(req,env,assets){
  const url=new URL(req.url);
  try{
    if(url.pathname.startsWith('/api/'))return await api(req,env,url);
    if(req.method!=='GET'&&req.method!=='HEAD')return error('Método no permitido.',405);
    const path=url.pathname==='/'?'/index.html':url.pathname;
    const asset=assets[path];if(!asset)return new Response('No encontrado',{status:404});
    const bytes=Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0));return new Response(req.method==='HEAD'?null:bytes,{headers:{'Content-Type':asset.type,'Cache-Control':path==='/index.html'||path==='/sw.js'?'no-cache':'public, max-age=3600','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
  }catch(e){console.error('Cantoral request error',e?.message);return error('No fue posible acceder al repertorio. Intenta nuevamente.',503)}
}
