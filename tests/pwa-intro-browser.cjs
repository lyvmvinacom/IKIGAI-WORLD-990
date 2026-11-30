// Playwright regression: logo integrity, visible-time animation, replay and skip.
const assert=require('node:assert/strict');
const {chromium,devices}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end()}try{res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file))}catch{res.writeHead(404);res.end()}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
 try{
 for(const [label,options]of [
  ['portrait',{...devices['iPhone 13 Pro Max']}],
  ['landscape',{...devices['iPhone 13 Pro Max'],viewport:{width:926,height:428}}],
  ['reduced',{...devices['iPhone 13 Pro Max'],reducedMotion:'reduce'}]
 ]){
  const context=await browser.newContext({...options,serviceWorkers:'block'});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  await page.goto(origin,{waitUntil:'load'});
  await page.locator('#ikPwaSplash.ik-intro-running').waitFor();
  assert.equal(await page.locator('.ik-splash-logo').getAttribute('src'),'pwa/brand-emblem.png');
  const logo=await page.locator('.ik-splash-logo').evaluate(img=>({complete:img.complete,width:img.naturalWidth,fit:getComputedStyle(img).objectFit,position:getComputedStyle(img).position}));
  assert.equal(logo.width,1774);assert.equal(logo.fit,'contain');assert.notEqual(logo.position,'absolute');
  // Decode the real art before starting; never use an enlarged, cropped app icon.
  await page.waitForTimeout(label==='reduced'?350:1100);
  assert.equal(await page.locator('.ik-splash-brand').evaluate(el=>Number(getComputedStyle(el).opacity)),1);
  assert.equal(await page.locator('.ik-splash-product').evaluate(el=>Number(getComputedStyle(el).opacity)),0);
  if(label==='portrait'){
    const first=await page.locator('.ik-intro-orbit').evaluate(el=>getComputedStyle(el).transform);
    await page.waitForTimeout(200);
    assert.notEqual(await page.locator('.ik-intro-orbit').evaluate(el=>getComputedStyle(el).transform),first,'orbit must actually move');
  }
  if(process.env.INTRO_PREVIEW_DIR)await page.screenshot({path:path.join(process.env.INTRO_PREVIEW_DIR,label+'-brand.png')});
  await page.waitForTimeout(800);
  assert.equal(await page.locator('#ikPwaSplash').evaluate(el=>el.classList.contains('ik-intro-world')),false,'brand must hold for three seconds');
  await page.locator('#ikPwaSplash.ik-intro-world').waitFor();
  await page.waitForTimeout(label==='reduced'?300:700);
  assert.equal(await page.locator('.ik-splash-product').evaluate(el=>Number(getComputedStyle(el).opacity)),1);
  if(process.env.INTRO_PREVIEW_DIR)await page.screenshot({path:path.join(process.env.INTRO_PREVIEW_DIR,label+'-world.png')});
  const splash=await page.locator('#ikPwaSplash').boundingBox();
  const title=await page.locator('.ik-splash-name').boundingBox();
  assert.ok(title.x>=0&&title.x+title.width<=splash.width+1,'title must fit');
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('#ikPwaSplash').count(),1,'world must also hold for three seconds');
  await page.locator('#ikPwaSplash').waitFor({state:'detached'});
  // Replay is a presentation overlay: it must not reset the game or auth form.
  await page.evaluate(()=>{document.getElementById('studentEmail').value='retained@example.invalid';document.getElementById('mapSettings').hidden=false});
  await page.locator('#ikPwaReplay').click();
  await page.locator('#ikPwaSplash.ik-intro-running').waitFor();
  await page.locator('.ik-intro-skip').click();
  assert.equal(await page.locator('#ikPwaSplash').count(),0);
  assert.equal(await page.locator('#studentEmail').inputValue(),'retained@example.invalid');
  assert.deepEqual(errors,[]);
  console.log('PASS',label,': complete logo, both stages, animation, automatic exit, replay, skip, retained login');
  await context.close();
 }
 // Simulate a slow logo download: the intro clock must wait for visible art.
 const c=await browser.newContext({serviceWorkers:'block'});const page=await c.newPage();
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort();if(u.pathname==='/pwa/brand-emblem.png')await new Promise(resolve=>setTimeout(resolve,700));return r.continue()});
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 await page.locator('#ikPwaSplash.ik-intro-running').waitFor();
 assert.equal(await page.locator('.ik-splash-logo').evaluate(img=>img.complete&&img.naturalWidth>0),true);
 assert.equal(await page.locator('#ikPwaSplash').evaluate(el=>el.classList.contains('ik-intro-world')),false);
 console.log('PASS slow image: intro begins after logo is ready');await c.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
