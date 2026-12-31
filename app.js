const $=id=>document.getElementById(id), moments=Music.MOMENTS;
const massMoments=moments.filter(m=>m!=='Adoración');
const seasons=Music.SEASONS;const keys=[...new Set([...Music.SH,...Music.FL])].flatMap(k=>[k,k+'m']);
const STORE='cantoral.repertorio.v1';const defaults=[{id:'demo-1',title:'Ejemplo de transposición',moment:'Entrada',key:'C',body:'{c: Verso de ejemplo}\n[C]Texto de prueba [G/B]para los acordes\n[Am7]Cambia el tono [Fmaj7]con los botones\n\n{c: Segunda línea}\n[Dm]Prueba el bajo [G7]y vuelve a [C]Do',demo:true},{id:'demo-2',title:'Ejemplo en tono menor',moment:'Comunión',key:'Am',body:'{c: Ejercicio de acordes}\n[Am]Texto de muestra [E7]sin melodía\n[F]Prueba [Dm7]los acordes [Am]menores',demo:true}];
let songs=[];try{const raw=localStorage.getItem(STORE);songs=raw===null?defaults:JSON.parse(raw);if(!Array.isArray(songs))throw Error();}catch(e){songs=[];setTimeout(()=>toast('No se pudo leer el repertorio local. Importa un respaldo.'),50)}const localSongs=songs.map(s=>({...s,local:true}));let editorAccess=false,editingVersion=0,listLimit=60,refreshing=false,view='library',massEditVersion=0,massEditorLoading=false;let selected=null, selectedMassMoment=null, shift=0,font=21,editing=null,installEvent=null,libraryScroll=0;const phone=()=>matchMedia('(max-width:760px)').matches;const form=$('songform');const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
function option(el,value,label=value){const o=document.createElement('option');o.value=value;o.textContent=label;el.append(o)}
option($('filter'),'','Todos los momentos');moments.forEach(m=>{option($('filter'),m);option(form.elements.moment,m)});keys.forEach(k=>option(form.elements.key,k));option($('season'),'','Todos los tiempos');seasons.forEach(s=>{option($('season'),s);const label=document.createElement('label');const input=document.createElement('input');input.type='checkbox';input.name='seasons';input.value=s;label.append(input,document.createTextNode(s));$('seasonChoices').append(label)});
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').classList.remove('show'),3400)}
function songIdentity(s){return JSON.stringify([s.title,Music.canonicalMoment(s.moment),s.key,s.body,Music.songSeasons(s).sort()])}
function combine(){const cloud=Shared.list(),ids=new Set(cloud.map(songIdentity));songs=[...cloud,...localSongs.filter(s=>!ids.has(songIdentity(s))&&(!s.demo||!cloud.length))];renderList();renderMass();renderSong()}
function updateRole(){const on=editorAccess&&navigator.onLine;$('roleLabel').textContent=on?'Modo encargado':'Modo consulta';$('login').hidden=on;$('logout').hidden=!on;$('add').hidden=!on;$('edit').hidden=!on;$('import').hidden=!on;$('editMass').hidden=!on;$('edit').disabled=!active();if(active())$('edit').textContent=active().local?'Publicar canción local':'Editar canción abierta'}
async function refresh(notify=false){if(refreshing)return;refreshing=true;try{const r=await Shared.sync();if(r.changed)combine();$('syncStatus').textContent=r.saved?'Repertorio actualizado · disponible sin conexión':'Repertorio actualizado · no se pudo guardar copia local';if(notify)toast('Repertorio actualizado')}catch(e){$('syncStatus').textContent='Sin sincronizar · mostrando la copia disponible';if(notify)toast(e.message)}finally{refreshing=false;await refreshPlan()}}
async function session(){try{const r=await Shared.api('session');editorAccess=!!r.editor}catch{editorAccess=false}updateRole()}
async function saveShared(s){try{const r=await Shared.api('songs',s);await Shared.upsert(r.song);combine();await refresh();return r.song}catch(e){if(e.status===401){editorAccess=false;updateRole()}toast(e.message);return null}}
function ensureEditor(){if(editorAccess&&navigator.onLine)return true;toast('Para publicar o editar, ingresa como encargado con internet.');return false}

function currentMassSong(moment,id){
  return songs.find(s=>s.id===id&&Music.massEligible(s,moment))
}
function renderMass(){
  const plan=Shared.plan(),slots=plan?.slots||{},mass=view==='mass';
  $('library').hidden=mass;$('massLibrary').hidden=!mass;$('back').textContent=mass?'‹ Cantos de misa':'‹ Repertorio';
  $('massReaderTabs').hidden=!mass;
  // If a shared song was removed, reassigned or changed to another moment, do not keep showing a stale selection.
  if(mass&&selected&&currentMassSong(selectedMassMoment,slots[selectedMassMoment])?.id!==selected){
    selected=null;selectedMassMoment=null;document.body.classList.remove('reading','focus-mode');$('focus').textContent='Solo canto';
  }
  for(const id of ['massSlots','massReaderTabs']){
    const container=$(id);container.replaceChildren();
    massMoments.forEach(moment=>{
      const slot=slots[moment],song=currentMassSong(moment,slot),button=document.createElement('button'),name=document.createElement('strong'),title=document.createElement('small');
      button.type='button';const isActive=!!song&&moment===selectedMassMoment&&song.id===selected;
      button.className='mass-tab'+(isActive?' active':'');button.disabled=!song;
      button.setAttribute('aria-pressed',String(isActive));
      name.textContent=moment;title.textContent=song?song.title:slot?'Actualiza el repertorio':'Sin seleccionar';
      button.append(name,title);button.onclick=()=>{if(song)openSong(song.id,moment)};
      container.append(button);
    });
  }
  if(mass&&selected&&phone())requestAnimationFrame(()=>{
    const tabs=$('massReaderTabs'),activeTab=tabs.querySelector('.active');
    if(!activeTab||!tabs.clientWidth)return;
    const b=activeTab.getBoundingClientRect(),a=tabs.getBoundingClientRect();
    if(b.left<a.left)tabs.scrollLeft-=a.left-b.left;
    else if(b.right>a.right)tabs.scrollLeft+=b.right-a.right;
  });
}
async function refreshPlan(){
  if(!navigator.onLine){$('massStatus').textContent=Shared.plan()?'Sin conexión · mostrando la selección guardada':'Conéctate para descargar los cantos de misa.';return false}
  try{
    const result=await Shared.syncPlan();
    if(result.changed){renderMass();renderSong()}
    $('massStatus').textContent=result.saved?'Selección actualizada · guardada en dispositivo':'Cantos de misa actualizados · no se pudo guardar copia local';
    return true
  }catch(e){$('massStatus').textContent=Shared.plan()?'Sin sincronizar · mostrando la selección guardada':'No se pudo descargar la selección. Intenta sincronizar.';return false}
}
function changeView(next){
  view=next;selected=null;selectedMassMoment=null;libraryScroll=0;shift=0;$('accidental').value='auto';
  document.body.classList.remove('reading','focus-mode');$('focus').textContent='Solo canto';
  document.body.classList.toggle('mass-view',view==='mass');
  renderList();renderMass();renderSong();window.scrollTo(0,0);
  if(view==='mass')refreshPlan()
}
async function prepareMass(){
  if(!ensureEditor()||massEditorLoading)return;
  massEditorLoading=true;$('editMass').disabled=true;
  try{
    // Use the latest published repertory for the selectors, never local/demo songs.
    const sync=await Shared.sync();if(sync.changed)combine();
    if(!await refreshPlan())return toast('No se pudo actualizar la selección. Intenta de nuevo.');
    const plan=Shared.plan();
    if(!plan)return toast('No se pudo descargar los cantos de misa.');
    massEditVersion=plan.version;$('massChoices').replaceChildren();
    const published=Shared.list().filter(s=>!s.local&&!s.demo);
    massMoments.forEach(moment=>{
      const label=document.createElement('label'),select=document.createElement('select');
      label.textContent=moment+(Music.FREE_MASS_MOMENTS.includes(moment)?' · cantos generales':'');select.name=moment;option(select,'','Sin seleccionar');
      published.filter(s=>Music.massEligible(s,moment)).sort((a,b)=>a.title.localeCompare(b.title,'es')).forEach(s=>option(select,s.id,s.title+' · '+s.key+(Music.FREE_MASS_MOMENTS.includes(moment)?' · '+Music.canonicalMoment(s.moment):'')+(Music.songSeasons(s).length?' · '+Music.songSeasons(s).join(', '):'')));
      select.value=plan.slots[moment]||'';if(!select.value)select.value='';
      label.append(select);$('massChoices').append(label)
    });
    $('massEditor').showModal()
  }catch(e){toast(e.message)}finally{massEditorLoading=false;$('editMass').disabled=false}
}
function matching(){return songs.filter(s=>Music.seasonMatches(s,$('season').value)&&(!$('filter').value||Music.canonicalMoment(s.moment)===$('filter').value)&&Music.normalize(s.title).includes(Music.normalize($('search').value.trim()))).sort((a,b)=>a.title.localeCompare(b.title,'es'))}
function renderList(){$('clearFilters').hidden=!($('season').value||$('filter').value||$('search').value.trim());const filtered=matching();$('songs').replaceChildren();$('count').textContent=filtered.length+' '+(filtered.length===1?'canción':'canciones');$('moreSongs').hidden=filtered.length<=listLimit;if(!filtered.length){const p=document.createElement('p');p.className='hint';p.textContent='No hay canciones que coincidan.';$('songs').append(p)}filtered.slice(0,listLimit).forEach(s=>{const b=document.createElement('button');b.className='song-card'+(s.id===selected?' active':'');b.setAttribute('role','listitem');const strong=document.createElement('strong');strong.textContent=s.title;const small=document.createElement('small');small.textContent=Music.canonicalMoment(s.moment)+' · '+s.key+' · '+(Music.songSeasons(s).join(', ')||'Tiempo Ordinario')+(s.demo?' · Muestra':s.local?' · Solo este dispositivo':'');b.append(strong,small);b.onclick=()=>openSong(s.id);$('songs').append(b)})}
function active(){return songs.find(s=>s.id===selected)}
function openSong(id,massMoment=null){if(phone()&&!document.body.classList.contains('reading'))libraryScroll=window.scrollY;selected=id;selectedMassMoment=view==='mass'?massMoment:null;shift=0;$('accidental').value='auto';document.body.classList.add('reading');renderList();renderMass();renderSong();if(phone())window.scrollTo(0,0)}
function renderSong(){const s=active();updateRole();$('reader').hidden=!s;$('empty').hidden=!!s||view==='mass';$('massEmpty').hidden=!!s||view!=='mass';if(!s){document.body.classList.remove('reading','focus-mode');return}const mode=$('accidental').value==='auto'?Music.autoMode(s.key,shift):$('accidental').value;$('moment').textContent=(view==='mass'&&selectedMassMoment?selectedMassMoment:Music.canonicalMoment(s.moment))+' · '+(Music.songSeasons(s).join(', ')||'Tiempo Ordinario')+(s.demo?' · Muestra':s.local?' · Solo este dispositivo':'');$('title').textContent=s.title;$('original').textContent='Tono original: '+s.key;$('currentKey').textContent=Music.displayKey(s.key,shift,mode);$('sheet').replaceChildren();s.body.split(/\r?\n/).forEach(line=>{let el=document.createElement('div');const section=line.match(/^\{(?:c|comment):\s*(.*?)\}$/i);if(section){el.className='section';el.textContent=section[1]}else if(!line){el.className='blank'}else{el.className='line';Music.chordLine(line).forEach(({chord,lyric})=>{const chunk=document.createElement('span');chunk.className='chunk';const c=document.createElement('span');c.className=chord?'chord has-chord':'chord';c.textContent=chord?Music.transpose(chord,shift,mode):'\u00a0';const w=document.createElement('span');w.className='words';w.textContent=lyric||'\u00a0';chunk.append(c,w);el.append(chunk)})}$('sheet').append(el)});}
$('search').oninput=$('filter').onchange=$('season').onchange=()=>{listLimit=60;renderList();if(selected&&!matching().some(s=>s.id===selected)){selected=null;renderSong()}};
$('back').onclick=()=>{document.body.classList.remove('reading','focus-mode');$('focus').textContent='Solo canto';if(view==='mass'){selected=null;selectedMassMoment=null;renderMass();renderSong()}requestAnimationFrame(()=>window.scrollTo(0,libraryScroll))};$('up').onclick=()=>{shift++;renderSong()};$('down').onclick=()=>{shift--;renderSong()};$('reset').onclick=()=>{shift=0;$('accidental').value='auto';renderSong()};$('accidental').onchange=renderSong;$('fontUp').onclick=()=>{font=Math.min(36,font+2);document.documentElement.style.setProperty('--sheet-size',font+'px')};$('fontDown').onclick=()=>{font=Math.max(14,font-2);document.documentElement.style.setProperty('--sheet-size',font+'px')};$('focus').onclick=()=>{const focused=document.body.classList.toggle('focus-mode');$('focus').textContent=focused?'Salir lectura':'Solo canto'};
function editor(s){if(!ensureEditor())return;editing=s&&!s.local?s.id:uid();editingVersion=s&&!s.local?s.version:0;form.reset();$('editorTitle').textContent=s?.local?'Publicar canción local':s?'Editar canción':'Nueva canción';$('remove').hidden=!s||!!s.local;form.elements.title.value=s?.title||'';const momentInput=form.elements.moment;momentInput.replaceChildren();moments.forEach(m=>option(momentInput,m));const originalMoment=s?Music.canonicalMoment(s.moment):'Entrada';if(!moments.includes(originalMoment))option(momentInput,originalMoment,originalMoment+' (anterior)');momentInput.value=originalMoment;form.elements.key.value=s?.key||'C';form.elements.body.value=s?.body||'';const selectedSeasons=Music.songSeasons(s||{});form.querySelectorAll('[name=seasons]').forEach(x=>x.checked=selectedSeasons.includes(x.value));$('editor').showModal();form.elements.title.focus()}
const manage=$('manage');const closeMenu=()=>{manage.open=false};
$('showLibrary').onclick=()=>{closeMenu();changeView('library')};
$('showMass').onclick=()=>{closeMenu();changeView('mass')};
$('massReturn').onclick=()=>changeView('library');
$('editMass').onclick=prepareMass;
$('closeMassEditor').onclick=$('cancelMass').onclick=()=>$('massEditor').close();
$('massForm').onsubmit=async e=>{
  e.preventDefault();if(!ensureEditor())return;
  const form=e.currentTarget,button=form.querySelector('[type=submit]'),slots={};
  massMoments.forEach(moment=>{const value=form.elements[moment]?.value;if(value)slots[moment]=value});
  button.disabled=true;
  try{
    const result=await Shared.savePlan({version:massEditVersion,slots});
    $('massEditor').close();renderMass();renderSong();
    $('massStatus').textContent=result.saved?'Selección actualizada · guardada en dispositivo':'Cantos de misa actualizados · no se pudo guardar copia local';
    toast('Cantos de misa guardados para todos')
  }catch(e){
    if(e.status===401){editorAccess=false;updateRole()}
    if(e.status===409){$('massEditor').close();await refreshPlan()}
    toast(e.message)
  }finally{button.disabled=false}
};

$('login').onclick=()=>{closeMenu();if(!navigator.onLine)return toast('Conéctate a internet para ingresar.');$('loginForm').reset();$('loginDialog').showModal();$('loginForm').elements.code.focus()};
$('closeLogin').onclick=()=>$('loginDialog').close();
$('loginForm').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,button=f.querySelector('[type=submit]');button.disabled=true;try{await Shared.api('login',{code:f.elements.code.value});editorAccess=true;f.reset();$('loginDialog').close();updateRole();toast('Acceso de encargado activado')}catch(err){toast(err.message)}finally{button.disabled=false}};
$('logout').onclick=async()=>{closeMenu();try{await Shared.api('logout',{});editorAccess=false;updateRole();toast('Sesión cerrada')}catch(e){toast(e.message)}};
$('sync').onclick=()=>{closeMenu();refresh(true);session()};
$('moreSongs').onclick=()=>{listLimit+=60;renderList()};

$('add').onclick=()=>{closeMenu();editor()};$('emptyadd').onclick=()=>{manage.open=true;(editorAccess?$('add'):$('login')).focus()};
$('edit').onclick=()=>{const s=active();if(s){closeMenu();editor(s)}};
document.addEventListener('click',e=>{if(manage.open&&!manage.contains(e.target)&&e.target!==$('emptyadd'))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&manage.open){closeMenu();manage.querySelector('summary').focus()}});
$('clearFilters').onclick=()=>{$('search').value='';$('filter').value='';$('season').value='';renderList()};$('cancel').onclick=$('close').onclick=()=>$('editor').close();form.onsubmit=async e=>{e.preventDefault();if(!ensureEditor())return;const d=new FormData(form);const song={id:editing||uid(),version:editingVersion,title:d.get('title').trim(),moment:d.get('moment'),key:d.get('key'),body:d.get('body').trim(),seasons:d.getAll('seasons')};if(!song.title||!song.body)return toast('Completa el título y la letra.');const button=form.querySelector('[type=submit]');button.disabled=true;try{const saved=await saveShared(song);if(saved){$('editor').close();if(view==='mass'&&(Shared.plan()?.slots?.[selectedMassMoment]!==saved.id||!Music.massEligible(saved,selectedMassMoment)))changeView('library');$('search').value='';$('filter').value='';$('season').value='';openSong(saved.id,selectedMassMoment);toast('Canción publicada para todos')}}finally{button.disabled=false}};
$('remove').onclick=async()=>{if(!ensureEditor()||!editingVersion||!confirm('¿Retirar esta canción del repertorio de todos los músicos?'))return;try{await Shared.api('songs/delete',{id:editing,version:editingVersion});await Shared.upsert({id:editing,deleted:true});selected=null;$('editor').close();combine();await refresh();toast('Canción retirada del repertorio')}catch(e){toast(e.message)}};
function validSong(x){return x&&typeof x.title==='string'&&x.title.trim()&&typeof x.body==='string'&&x.body.trim()&&typeof x.moment==='string'&&keys.includes(x.key)}
function fromText(text,name){const fields={};const body=text.split(/\r?\n/).filter(line=>{const m=line.match(/^\{(title|t|key|moment|season|tiempo|subtitle|st):\s*(.*?)\}$/i);if(m){fields[m[1].toLowerCase()]=m[2];return false}return true}).join('\n').trim();return {id:uid(),title:(fields.title||fields.t||name.replace(/\.[^.]+$/,'')).trim(),key:keys.includes(fields.key)?fields.key:'C',moment:Music.canonicalMoment(fields.moment),seasons:(fields.season||fields.tiempo||'').split(/[,;]+/).map(t=>t.trim()).filter(t=>seasons.includes(t)),body}}
$('import').onclick=()=>{closeMenu();if(ensureEditor())$('files').click()};$('files').onchange=async()=>{if(!ensureEditor())return;let imported=[],errors=[];for(const f of $('files').files){try{if(f.size>5e6)throw Error('Archivo mayor de 5 MB');const t=await f.text();if(/\.json$/i.test(f.name)){const d=JSON.parse(t),a=Array.isArray(d)?d:d.songs;if(!Array.isArray(a)||!a.length||!a.every(validSong))throw Error('Respaldo inválido');imported.push(...a.filter(s=>!s.demo).map(s=>({...s,moment:Music.canonicalMoment(s.moment),id:uid(),version:0,seasons:Music.songSeasons(s)})))}else{const s=fromText(t,f.name);if(!validSong(s))throw Error('Archivo sin contenido');imported.push({...s,version:0})}}catch(e){errors.push(f.name)}}$('files').value='';const seen=new Set(Shared.list().map(songIdentity)),unique=imported.filter(s=>{const k=songIdentity(s);if(seen.has(k))return false;seen.add(k);return true});if(!unique.length)return toast('No hay canciones nuevas válidas.');if(!confirm('¿Publicar '+unique.length+' canciones para todos los músicos que abran el enlace?'))return;let ok=0,failed=errors.length;for(const s of unique){try{if(!moments.includes(s.moment))throw Error('Momento inválido');const r=await Shared.api('songs',s);await Shared.upsert(r.song);ok++}catch(e){failed++}}combine();await refresh();toast(ok+' publicadas · '+(imported.length-unique.length)+' duplicadas · '+failed+' no publicadas')};
$('backup').onclick=()=>{closeMenu();const b=new Blob([JSON.stringify({version:1,songs},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='cantoral-respaldo-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Respaldo exportado')};
function connection(){$('connection').textContent=navigator.onLine?'En línea':'Sin conexión';updateRole();if(navigator.onLine){session();refresh()}else{$('syncStatus').textContent='Sin conexión · copia disponible';refreshPlan()}}window.addEventListener('online',connection);window.addEventListener('offline',connection);$('connection').textContent=navigator.onLine?'En línea':'Sin conexión';updateRole();window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('install').hidden=false});$('install').onclick=async()=>{closeMenu();if(installEvent){await installEvent.prompt();installEvent=null;$('install').hidden=true}};$('updateApp').onclick=async()=>{closeMenu();if(!navigator.onLine)return toast('Conéctate a internet para actualizar.');try{const reg=await navigator.serviceWorker?.getRegistration();if(reg)await reg.update()}catch(e){}const next=new URL(location.href);next.searchParams.set('actualizar',Date.now());location.replace(next.href)};
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>r.update().catch(()=>{})).catch(()=>toast('No fue posible habilitar el modo sin conexión.'));renderList();Shared.restore().then(saved=>{combine();if(!saved)$('syncStatus').textContent='No se pudo abrir la copia local';if(navigator.onLine){session();refresh()}else refreshPlan()});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine){session();refresh()}});setInterval(()=>{if(!document.hidden&&navigator.onLine)refresh()},60000);if(songs.length&&matchMedia('(min-width:761px)').matches)openSong(songs[0].id);
