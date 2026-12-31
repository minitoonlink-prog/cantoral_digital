import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {handle} from './index.mjs';
const sql=new DatabaseSync(':memory:');
for(const file of ['drizzle/0000_cantoral.sql','drizzle/0001_mass_plan.sql'])for(const migration of (await readFile(file,'utf8')).split('--> statement-breakpoint'))sql.exec(migration);
const DB={prepare(q){let args=[];return {bind(...a){args=a;return this},async all(){return {results:sql.prepare(q).all(...args)}},async first(){return sql.prepare(q).get(...args)||null},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}}}};
const env={DB,CANTORAL_EDITOR_CODE:'test-only-code-please-do-not-deploy',CANTORAL_SESSION_KEY:'test-session-key-only'};
const origin='https://example.test',call=(path,body,cookie,otherOrigin=origin)=>handle(new Request(origin+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json',Origin:otherOrigin}),...(cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
const sample={id:crypto.randomUUID(),title:'Ejemplo ficticio',moment:'Entrada',key:'C',body:'[C]Texto de prueba',seasons:['Adviento'],version:0};
assert.equal((await call('/api/songs',sample)).status,401);
assert.equal((await call('/api/login',{code:'incorrecto'})).status,401);
const login=await call('/api/login',{code:env.CANTORAL_EDITOR_CODE});assert.equal(login.status,200);
const cookie=login.headers.get('Set-Cookie').split(';')[0];assert.match(login.headers.get('Set-Cookie'),/HttpOnly; Secure; SameSite=Strict/);
assert.deepEqual(await (await call('/api/session',undefined,cookie)).json(),{editor:true});
assert.equal((await call('/api/songs',sample,cookie,'https://invalid.test')).status,403);
assert.equal((await call('/api/songs',{...sample,moment:'Otro'},cookie)).status,400);
let a=await (await call('/api/songs',sample,cookie)).json();assert.equal(a.song.version,1);
let first=await (await call('/api/songs?since=0')).json();assert.equal(first.songs[0].title,sample.title);assert.equal(first.cursor,1);
assert.equal((await call('/api/songs',sample,cookie)).status,200);
assert.equal((await (await call('/api/songs?since=1')).json()).songs.length,0);
a=await (await call('/api/songs',{...sample,title:'Actualizado',version:1},cookie)).json();assert.equal(a.song.version,2);
assert.equal((await call('/api/songs',{...sample,version:1},cookie)).status,409);
assert.equal((await call('/api/songs/delete',{id:sample.id,version:2})).status,401);
assert.equal((await call('/api/songs/delete',{id:sample.id,version:2},cookie)).status,200);
a=await (await call('/api/songs?since=2')).json();assert.equal(a.songs[0].deleted,true);assert.equal(a.cursor,3);
assert.equal((await call('/api/songs',sample,cookie)).status,409);
assert.equal(sql.prepare('SELECT body FROM songs WHERE id=?').get(sample.id).body,sample.body);
assert.equal((await call('/api/songs',sample,cookie+'bad')).status,401);
console.log('D1 simulated SQLite: anonymous read, protected writes, invalid key, edit conflict, incremental sync, idempotent create, soft deletion: OK');

const blank=await (await call('/api/mass')).json();
assert.deepEqual(blank,{plan:{version:0,slots:{}}});
const entrance={...sample,id:crypto.randomUUID(),title:'Prueba ficticia de entrada'};
const piedad={...sample,id:crypto.randomUUID(),title:'Prueba ficticia de piedad',moment:'Piedad'};
const adoration={...sample,id:crypto.randomUUID(),title:'Prueba ficticia de adoración',moment:'Adoración'};
for(const song of [entrance,piedad,adoration])assert.equal((await call('/api/songs',song,cookie)).status,200);
const plan={version:0,slots:{Entrada:entrance.id,Piedad:piedad.id}};
assert.equal((await call('/api/mass',plan)).status,401);
assert.equal((await call('/api/mass',plan,cookie+'bad')).status,401);
assert.equal((await call('/api/mass',plan,cookie,'https://invalid.test')).status,403);
assert.equal((await call('/api/mass',{version:-1,slots:{}},cookie)).status,400);
assert.equal((await call('/api/mass',{version:0,slots:[entrance.id]},cookie)).status,400);
assert.equal((await call('/api/mass',{version:0,slots:{Adoración:adoration.id}},cookie)).status,400);
assert.equal((await call('/api/mass',{version:0,slots:{Piedad:entrance.id}},cookie)).status,400);
assert.equal((await call('/api/mass',{version:0,slots:{Entrada:sample.id}},cookie)).status,400);
assert.deepEqual(await (await call('/api/mass')).json(),blank);
const saved=await (await call('/api/mass',plan,cookie)).json();
assert.deepEqual(saved,{plan:{version:1,slots:plan.slots}});
assert.deepEqual(await (await call('/api/mass')).json(),saved);
assert.equal((await call('/api/mass',{...plan,slots:{}},cookie)).status,409);
assert.equal((await call('/api/mass',{version:3,slots:{}},cookie)).status,409);
assert.deepEqual(await (await call('/api/mass')).json(),saved);
const updated=await (await call('/api/mass',{version:1,slots:{Piedad:piedad.id}},cookie)).json();
assert.deepEqual(updated,{plan:{version:2,slots:{Piedad:piedad.id}}});
assert.equal((await call('/api/songs',{...piedad,moment:'Gloria',version:1},cookie)).status,200);
assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version:2,slots:{}}});
assert.equal((await call('/api/mass',{version:2,slots:{Piedad:piedad.id}},cookie)).status,400);
assert.equal((await call('/api/mass',{version:2,slots:{Gloria:piedad.id}},cookie)).status,200);
assert.equal((await call('/api/songs/delete',{id:piedad.id,version:2},cookie)).status,200);
assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version:3,slots:{}}});
assert.equal((await call('/api/mass',{version:3,slots:{}},cookie)).status,200);
assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version:4,slots:{}}});
assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM songs').get().n,4);
console.log('Mass plan: anonymous read, authorization/CSRF, validation, optimistic versioning, published moment matching, categorization/soft deletion safety, clearing, no song mutation: OK');

// Only Entrada, Comunión and Salida accept other general-purpose published songs.
const free=['Entrada','Comunión','Salida'],restricted=['Piedad','Gloria','Aleluya','Ofertorio','Santo','Cordero'];
const allMoments=['Entrada','Piedad','Gloria','Aleluya','Ofertorio','Santo','Cordero','Comunión','Salida','Adoración'];
const catalogue=[];
for(const moment of allMoments){
  const item={...sample,id:crypto.randomUUID(),title:'Ejercicio '+moment,moment};
  assert.equal((await call('/api/songs',item,cookie)).status,200);
  catalogue.push(item);
}
let version=4;
for(const target of [...free,...restricted]){
  for(const candidate of catalogue){
    const accepted=(free.includes(target)&&[...free,'Adoración'].includes(candidate.moment))||target===candidate.moment;
    const payload={version,slots:{[target]:candidate.id}};
    const answer=await call('/api/mass',payload,cookie);
    assert.equal(answer.status,accepted?200:400,target+' / '+candidate.moment);
    if(accepted){
      version++;
      assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version,slots:payload.slots}});
    }
  }
  assert.equal((await call('/api/mass',{version,slots:{[target]:sample.id}},cookie)).status,400);
  assert.equal((await call('/api/mass',{version,slots:{[target]:crypto.randomUUID()}},cookie)).status,400);
}
const cross= catalogue.find(x=>x.moment==='Adoración');
const repeated=Object.fromEntries(free.map(target=>[target,cross.id]));
assert.equal((await call('/api/mass',{version,slots:repeated},cookie)).status,200);version++;
assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version,slots:repeated}});
assert.equal((await call('/api/songs',{...cross,moment:'Entrada',version:1},cookie)).status,200);
assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version,slots:repeated}});
assert.equal((await call('/api/songs',{...cross,moment:'Gloria',version:2},cookie)).status,200);
assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version,slots:{}}});
assert.equal((await call('/api/mass',{version,slots:repeated},cookie)).status,400);
assert.equal((await call('/api/songs',{...cross,moment:'Adoración',version:3},cookie)).status,200);
assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version,slots:repeated}});
assert.equal((await call('/api/songs/delete',{id:cross.id,version:4},cookie)).status,200);
assert.deepEqual(await (await call('/api/mass')).json(),{plan:{version,slots:{}}});
assert.equal((await call('/api/mass',{version,slots:repeated},cookie)).status,400);
console.log('Mass flexible slots: complete moment matrix, shared read, duplicate slots, reclassification, deletion and missing IDs: OK');
