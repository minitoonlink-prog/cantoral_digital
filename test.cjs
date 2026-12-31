const assert=require('node:assert/strict'), M=require('./music.js');
assert.equal(M.transpose('Cmaj7',2),'Dmaj7');assert.equal(M.transpose('G/B',2),'A/C#');assert.equal(M.transpose('F#m7b5',-1),'Fm7b5');assert.equal(M.transpose('Bb/D',2,'flat'),'C/E');assert.equal(M.transpose('C#sus4/G#',0,'original'),'C#sus4/G#');assert.equal(M.transpose('C7(#9)',-2,'flat'),'Bb7(#9)');assert.equal(M.displayKey('Am',2,'sharp'),'Bm');assert.equal(M.normalize('Canción'),'cancion');assert.deepEqual(M.chordLine('[C]a [G/B]b'),[{chord:'C',lyric:'a '},{chord:'G/B',lyric:'b'}]);for(let n=-24;n<=24;n++)for(const x of M.SH)assert.equal(M.pitch(M.transpose(M.transpose(x,n),-n)),M.pitch(x));console.log('Transposición, acordes, bajos, búsqueda y formato: OK');

assert.equal(M.seasonMatches({seasons:['Adviento','Navidad']},'Navidad'),true);assert.equal(M.seasonMatches({seasons:['Adviento']},'Pascua'),false);assert.equal(M.seasonMatches({},'Pascua'),false);for(const season of M.SEASONS){assert.equal(M.seasonMatches({},season),season==='Tiempo Ordinario');assert.equal(M.seasonMatches({seasons:[]},season),season==='Tiempo Ordinario');assert.equal(M.seasonMatches({seasons:[season]},season),true);assert.equal(M.seasonMatches({seasons:['Navidad','Adviento']},season),['Navidad','Adviento'].includes(season));}assert.equal(M.seasonMatches({seasons:[]},''),true);assert.equal(M.seasonMatches({seasons:['Cuaresma']},''),true);console.log('Tiempos litúrgicos: OK');

assert.deepEqual(M.MOMENTS,["Entrada","Piedad","Gloria","Aleluya","Ofertorio","Santo","Cordero","Comunión","Salida","Adoración"]);assert.equal(M.canonicalMoment("Perdón"),"Piedad");assert.equal(M.canonicalMoment("Cordero de Dios"),"Cordero");assert.equal(M.canonicalMoment("comunion"),"Comunión");assert.equal(M.canonicalMoment("Salmo"),"Salmo");assert.equal(M.canonicalMoment(""),"Sin clasificar");console.log("Diez momentos y compatibilidad anterior: OK");

const adjacent='[Cmaj7][Ebm7]Texto [F#sus4][G/B]original';
assert.deepEqual(M.chordLine(adjacent),[{chord:'Cmaj7',lyric:''},{chord:'Ebm7',lyric:'Texto '},{chord:'F#sus4',lyric:''},{chord:'G/B',lyric:'original'}]);
assert.deepEqual(M.chordLine(adjacent).map(x=>M.transpose(x.chord,2,'sharp')),['Dmaj7','Fm7','G#sus4','A/C#']);
assert.equal(M.chordLine('[C]a[G]mor').map(x=>x.lyric).join(''),'amor');
assert.deepEqual(M.chordLine('[Cmaj7] [Ebm7]'),[{chord:'Cmaj7',lyric:' '},{chord:'Ebm7',lyric:''}]);
console.log('Acordes consecutivos, cifrado y letra sin alteraciones: OK');

const flexible=['Entrada','Comunión','Salida'];
for(const target of M.MOMENTS)for(const moment of M.MOMENTS){
  const song={moment};
  const expected=target!=='Adoración'&&((flexible.includes(target)&&[...flexible,'Adoración'].includes(moment))||moment===target);
  assert.equal(M.massEligible(song,target),expected,target+' / '+moment);
}
for(const target of M.MOMENTS){
  for(const state of ['local','demo','deleted'])assert.equal(M.massEligible({moment:target,[state]:true},target),false);
  assert.equal(M.massEligible(null,target),false);
}
console.log('Selector de misa: matriz completa de momentos y exclusión de cantos no publicados: OK');
