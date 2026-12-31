const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const fixture={id:'00000000-0000-4000-8000-000000000001',title:'Ejercicio de espaciado',moment:'Adoración',key:'C',body:'[Cmaj7][Ebm7][F#sus4][G/B]Palabra\n[C]a[G]mor\n[Cmaj7][Ebm7][F#sus4][G/B][F#m7][Bm7b5][G7]texto largo de ejemplo',version:1,seasons:[]};
const fixed={...fixture,id:'00000000-0000-4000-8000-000000000002',title:'Ejercicio fijo',moment:'Piedad'};
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const api={'/api/songs':{songs:Number(url.searchParams.get('since'))?[]:[fixture,fixed],cursor:2,more:false},'/api/session':{editor:true},'/api/mass':{plan:{version:1,slots:{Entrada:fixture.id,Comunión:fixture.id,Salida:fixture.id,Piedad:fixed.id}}}};
  if(api[url.pathname]){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(api[url.pathname]))}
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!/^[\w.-]+$/.test(name)||!fs.existsSync(path.join(__dirname,name))){res.statusCode=404;return res.end()}
  res.setHeader('Content-Type',types[path.extname(name)]||'application/octet-stream');fs.createReadStream(path.join(__dirname,name)).pipe(res);
});
async function checkSpacing(page){
  const bounds=await page.locator('#sheet .line').evaluateAll(lines=>lines.map(line=>{
    const chords=[...line.querySelectorAll('.has-chord')].map(node=>{const range=document.createRange();range.selectNodeContents(node);const r=range.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,text:node.textContent}});
    return chords;
  }));
  assert.ok(bounds.length>=3);
  let seen=0;
  for(const line of bounds)for(let i=1;i<line.length;i++){
    const previous=line[i-1],current=line[i];
    if(Math.abs(previous.top-current.top)<2){
      assert.ok(current.left-previous.right>=4,`Insufficient space between ${previous.text} and ${current.text}: ${current.left-previous.right}`);seen++;
    }else assert.ok(current.top>=previous.bottom-1,'Wrapped chord intersects previous line');
  }
  assert.ok(seen>0,'Expected adjacent chords on one row');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Horizontal page overflow');
  assert.deepEqual(await page.locator('#sheet .line').nth(1).locator('.words').allTextContents(),['a','mor']);
}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  try{
    const url='http://127.0.0.1:'+server.address().port;
    for(const width of [320,390,1280]){
      const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.goto(url);
      await page.locator('#season').selectOption('Navidad');
      assert.equal(await page.getByText(fixture.title,{exact:true}).count(),0);
      await page.locator('#season').selectOption('Tiempo Ordinario');
      await page.getByText(fixture.title,{exact:true}).first().click();
      await checkSpacing(page);
      await page.locator('#up').click();
      assert.equal(await page.locator('#sheet .has-chord').first().textContent(),'C#maj7');
      await checkSpacing(page);
      for(let i=0;i<9;i++)await page.locator('#fontUp').click();
      await checkSpacing(page);
      await page.locator('#focus').click();
      await checkSpacing(page);
      await page.locator('#focus').click();
      await page.locator('#manage summary').click();
      await page.locator('#showMass').click();
      await page.locator('#editMass').click();
      for(const moment of ['Entrada','Comunión','Salida']){
        const options=await page.locator(`#massChoices select[name="${moment}"] option`).evaluateAll(items=>items.map(x=>x.value));
        assert.ok(options.includes(fixture.id));assert.ok(!options.includes(fixed.id));
      }
      const fixedOptions=await page.locator('#massChoices select[name="Piedad"] option').evaluateAll(items=>items.map(x=>x.value));
      assert.ok(fixedOptions.includes(fixed.id));assert.ok(!fixedOptions.includes(fixture.id));
      await page.locator('#cancelMass').click();
      await page.locator('#massSlots button').first().click();
      assert.equal(await page.locator('#moment').textContent(),'Entrada · Tiempo Ordinario');
      assert.equal(await page.locator('#massReaderTabs .active').count(),1);
      await checkSpacing(page);
      await page.locator('#massReaderTabs button').filter({hasText:'Comunión'}).click();
      assert.equal(await page.locator('#moment').textContent(),'Comunión · Tiempo Ordinario');
      assert.equal(await page.locator('#massReaderTabs .active').count(),1);
      await checkSpacing(page);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(`Reader ${width}px: spacing, wrapping, transpose, zoom, focus and Mass mode: OK`);
    }
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
