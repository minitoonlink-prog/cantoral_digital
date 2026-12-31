// Offline conversion: no network, secrets, source queries or destination writes.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const moments=['Entrada','Piedad','Gloria','Aleluya','Ofertorio','Santo','Cordero','Comunión','Salida','Adoración'];
const seasons=['Adviento','Navidad','Cuaresma','Triduo Pascual','Pascua','Tiempo Ordinario'];
const keys=new Set('C C# Db D D# Eb E F F# Gb G G# Ab A A# Bb B'.split(' ').flatMap(k=>[k,k+'m']));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isVersion=(v,min=1)=>Number.isSafeInteger(v)&&v>=min;
const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!x.includes('\0');
const literal=s=>"'"+s.replaceAll("'","''")+"'";
const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
export function createMigration(snapshot){
  check(snapshot&&Array.isArray(snapshot.songs),'Snapshot inválido: se requiere songs.');
  check(snapshot.songs.length<=25000,'Snapshot demasiado grande; necesita una migración por lotes revisada.');
  const lookup=new Map(),sql=[
    '-- Importación única a una base nueva. Aplicar únicamente como migración D1.',
    '-- La migración falla si existe cualquier canto, cambio o selección anterior.',
    'CREATE TABLE _cantoral_import_guard (existing_rows INTEGER NOT NULL CHECK(existing_rows=0));',
    'INSERT INTO _cantoral_import_guard(existing_rows) SELECT (SELECT COUNT(*) FROM songs)+(SELECT COUNT(*) FROM song_changes)+(SELECT COUNT(*) FROM mass_plan);',
    'DROP TABLE _cantoral_import_guard;'
  ];
  for(const [index,song] of snapshot.songs.entries()){
    const label='Registro '+(index+1);
    check(song&&typeof song==='object'&&!song.deleted&&!song.demo&&!song.local,label+': se requieren únicamente cantos publicados activos.');
    check(typeof song.id==='string'&&uuid.test(song.id),label+': UUID inválido.');
    check(!lookup.has(song.id.toLowerCase()),label+': UUID duplicado.');
    check(isVersion(song.version),label+': versión inválida.');
    check(text(song.title,120)&&moments.includes(song.moment)&&keys.has(song.key)&&text(song.body,30000),label+': datos inválidos.');
    check(Array.isArray(song.seasons)&&song.seasons.length<=6&&song.seasons.every(x=>seasons.includes(x))&&new Set(song.seasons).size===song.seasons.length,label+': tiempos inválidos.');
    lookup.set(song.id.toLowerCase(),song);
    const fields=[song.id,song.title,song.moment,song.key,song.body,JSON.stringify(song.seasons)].map(literal);
    const statement='INSERT INTO songs(id,title,moment,song_key,body,seasons,version,deleted) VALUES('+fields.join(',')+','+song.version+',0);';
    check(Buffer.byteLength(statement,'utf8')<=95000,label+': demasiado grande para una sentencia D1; requiere revisión.');
    sql.push(statement);
  }
  const plan=snapshot.plan;
  check(plan&&isVersion(plan.version,0)&&plan.slots&&typeof plan.slots==='object'&&!Array.isArray(plan.slots),'Selección de misa inválida.');
  const entries=Object.entries(plan.slots);
  check(plan.version>0||entries.length===0,'Una selección inicial no puede tener cantos.');
  for(const [moment,id] of entries){
    check(moments.slice(0,9).includes(moment)&&typeof id==='string'&&uuid.test(id),'Momento o UUID en selección de misa inválido.');
    const song=lookup.get(id.toLowerCase());
    check(song&&(song.moment===moment||(['Entrada','Comunión','Salida'].includes(moment)&&['Entrada','Comunión','Salida','Adoración'].includes(song.moment)))&&song.id===id,'La selección referencia un canto inexistente, retirado o de otro momento.');
  }
  if(plan.version)sql.push('INSERT INTO mass_plan(id,version,slots) VALUES(1,'+plan.version+','+literal(JSON.stringify(plan.slots))+');');
  return sql.join('\n')+'\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==4)throw new Error('Uso: node scripts/import-snapshot.mjs <snapshot.json> <salida.sql>');
    const snapshot=JSON.parse(await readFile(process.argv[2],'utf8'));
    const sql=createMigration(snapshot);
    await writeFile(process.argv[3],sql,{flag:'wx',mode:0o600});
    console.log('Migración SQL privada generada: '+snapshot.songs.length+' cantos; versión de selección '+snapshot.plan.version+'. No se modificó ninguna base.');
  }catch(error){console.error('No se generó migración: '+(error instanceof SyntaxError?'JSON inválido':error.message));process.exitCode=1}
}
