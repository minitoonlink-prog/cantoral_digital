(function(root){
const SH=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], FL=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'], base={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function pitch(x){const m=String(x).match(/^([A-G])([#b♯♭]?)$/);return m?(base[m[1]]+(m[2]==='#'||m[2]==='♯'?1:m[2]==='b'||m[2]==='♭'?-1:0)+12)%12:null}
function note(x,n,mode){const p=pitch(x);return p===null?x:(mode==='flat'?FL:SH)[(p+n%12+12)%12]}
function transpose(chord,n,mode='sharp'){if(n===0&&mode==='original')return chord;const m=String(chord).match(/^([A-G][#b♯♭]?)([a-zA-Z0-9+°øΔ()#b♯♭-]*)(?:\/([A-G][#b♯♭]?))?$/); if(!m)return chord; return note(m[1],n,mode)+m[2]+(m[3]?'/'+note(m[3],n,mode):'')}
function keyParts(key){return String(key).match(/^([A-G][#b♯♭]?)(m?)$/)}
function autoMode(key,n){const p=keyParts(key);if(!p)return 'sharp';if(n===0)return 'original';const k=(pitch(p[1])+n%12+12)%12;return (p[2]?[0,3,5,7,10]:[3,5,8,10,1]).includes(k)?'flat':'sharp'}
function displayKey(key,n,mode){const m=keyParts(key);return m?(n===0&&mode==='original'?key:note(m[1],n,mode)+m[2]):key}
function chordLine(line){const re=/\[([^\]\n]+)\]/g;let a=[],prev=0,chord='',m;while((m=re.exec(line))){const lyric=line.slice(prev,m.index);if(lyric||chord)a.push({chord,lyric});chord=m[1];prev=re.lastIndex}const lyric=line.slice(prev);if(lyric||chord)a.push({chord,lyric});return a}
function normalize(s){return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
const SEASONS=["Adviento","Navidad","Cuaresma","Triduo Pascual","Pascua","Tiempo Ordinario"];function songSeasons(song){return Array.isArray(song.seasons)?[...new Set(song.seasons.filter(x=>SEASONS.includes(x)))]:[]}function seasonMatches(song,season){const a=songSeasons(song);return !season||a.length===0||a.includes(season)}const api={SEASONS,songSeasons,seasonMatches,SH,FL,pitch,note,transpose,autoMode,displayKey,chordLine,normalize,keyParts};if(typeof module!=='undefined')module.exports=api;else root.Music=api;
})(globalThis);
