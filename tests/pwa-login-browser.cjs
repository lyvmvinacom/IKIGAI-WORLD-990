// Run with: node tests/pwa-login-browser.cjs (Playwright + Chromium required).
// Authentication/RPC fixtures never contact Supabase or use real credentials.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {execFileSync} = require('node:child_process');
const {chromium, devices} = require('playwright');
const root = path.resolve(__dirname, '..');
const mime = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.svg':'image/svg+xml'};
const server = http.createServer((req,res) => {
  const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root + path.sep)) {res.writeHead(403); return res.end();}
  try {res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file));}
  catch {res.writeHead(404); res.end();}
});
const backend = `window.__qa={calls:[],error:null,allowed:true,restoring:false};
window.supabase={createClient(){return {
 auth:{stopAutoRefresh(){},getSession:async()=>({data:{session:null}}),signOut:async()=>({}),
 signInWithPassword:async({email,password})=>{__qa.calls.push(email);return __qa.error?{error:{message:__qa.error}}:{data:{user:{id:'00000000-0000-4000-8000-000000000001',email,app_metadata:{role:email.startsWith('giaovien')?'teacher':'student'},user_metadata:{nickname:'QA IKIGAI',gender:'male',avatar:0}}}}}},
 rpc:async(name)=>({data:name==='ikigai_account_status'?{allowed:__qa.allowed,teacher:__qa.calls.at(-1)?.startsWith('giaovien'),status:'pending'}:{nickname:'QA IKIGAI',xp:1234,coins:75,avatar:0}}),
 channel(){const ch={on(){return ch},subscribe(fn){setTimeout(()=>fn('SUBSCRIBED'),0);return ch},track:async()=>{},presenceState:()=>({}),send:async()=>{}};return ch},removeChannel:async()=>{}
}}};`;
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  try {
    for (const [label,config] of [
      ['desktop',{viewport:{width:1366,height:768}}],
      ['phone-portrait',devices['iPhone 13 Pro Max']],
      ['phone-landscape',{...devices['iPhone 13 Pro Max'],viewport:{width:926,height:428}}],
      ['pwa-portrait',{...devices['iPhone 13 Pro Max'],pwa:true}],
    ]) {
      const {pwa,...options}=config;
      const context=await browser.newContext({...options,serviceWorkers:'block'});
      if(pwa) await context.addInitScript(()=>Object.defineProperty(navigator,'standalone',{get:()=>true}));
      const page=await context.newPage();
      const errors=[]; page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.pathname.endsWith('/vendor/supabase-2.120.0.js'))return route.fulfill({contentType:'application/javascript',body:backend});
        if(url.hostname!=='127.0.0.1')return url.pathname.includes('supabase-js')?route.fulfill({contentType:'application/javascript',body:backend}):route.abort();
        if(process.env.PWA_TEST_BASELINE && /\/input-landscape\.(js|css)$/.test(url.pathname) && (process.env.PWA_TEST_BASELINE!=='js'||url.pathname.endsWith('.js')))return route.fulfill({contentType:mime[path.extname(url.pathname)],body:execFileSync('git',['show','HEAD:'+url.pathname.slice(1)],{cwd:root})});
        return route.continue();
      });
      await page.goto(origin,{waitUntil:'load'});
      // Optional world modules are outside this login/keyboard regression test.
      await page.evaluate(()=>{for(const k of ['IKIGAI_COSMETICS','IKIGAI_APPROVALS','IKIGAI_EXAM_HISTORY','IKIGAI_DIARY','IKIGAI_TASKS'])window[k]=undefined});
      await page.locator('#ikPwaSplash').waitFor({state:'detached'});
      if(pwa)assert.equal(await page.locator('#ikPwaInstallLogin').isVisible(),false);
      if(label!=='desktop') {
        assert.equal(await page.locator('#game').evaluate(el=>getComputedStyle(el).transform),'none');
        assert.equal(await page.locator('.login-card').evaluate(el=>getComputedStyle(el).overflowY),'visible','login must have a single scroll container');
      }
      await page.locator('[data-tab="teacher"]').click();
      await page.locator('#teacherEmail').fill('giaovienikigai01');
      await page.locator('#teacherPassword').fill('fixture-password');
      if(label!=='desktop') {
        // Safari keeps layout dimensions while the software keyboard shrinks
        // and pans visualViewport. Reproduce that sequence, including blur.
        await page.evaluate(()=>{
          window.__qaViewport={height:240,offsetTop:42};
          for(const key of ['height','offsetTop'])Object.defineProperty(visualViewport,key,{configurable:true,get:()=>__qaViewport[key]});
          visualViewport.dispatchEvent(new Event('resize'));
        });
        await page.waitForTimeout(250);
        const before=await page.locator('.login-card').evaluate(el=>el.getBoundingClientRect().top + document.getElementById('login').scrollTop);
        await page.locator('#teacherSignIn').focus();
        await page.waitForTimeout(40);
        assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--input-viewport-height')),'240px','blur must not expand the form before click');
        const after=await page.locator('.login-card').evaluate(el=>el.getBoundingClientRect().top + document.getElementById('login').scrollTop);
        assert.ok(Math.abs(before-after)<1,'blur must not recenter the login card');
        // Viewport scroll must not recursively call scrollIntoView.
        await page.evaluate(()=>{window.__qaScrolls=0;const orig=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(...args){__qaScrolls++;return orig.apply(this,args)};for(let i=0;i<8;i++)visualViewport.dispatchEvent(new Event('scroll'))});
        await page.waitForTimeout(60);
        assert.equal(await page.evaluate(()=>__qaScrolls),0);
        await page.evaluate(()=>{__qaViewport.height=innerHeight;__qaViewport.offsetTop=0;visualViewport.dispatchEvent(new Event('resize'))});
      }
      await page.evaluate(()=>__qa.error='Invalid login credentials');
      await page.locator('#teacherSignIn').click();
      await page.waitForFunction(()=>document.getElementById('loginStatus').textContent.includes('chưa đúng'));
      assert.equal(await page.locator('#teacherSignIn').isEnabled(),true);
      await page.evaluate(()=>{__qa.error=null;__qa.allowed=false});
      await page.locator('#teacherSignIn').click();
      await page.waitForFunction(()=>document.getElementById('loginStatus').textContent.includes('phê duyệt'));
      assert.equal(await page.locator('#login').isVisible(),true,'pending account must stay blocked');
      await page.evaluate(()=>__qa.allowed=true);
      await page.locator('#teacherSignIn').click();
      await page.locator('#login').waitFor({state:'hidden'});
      await page.waitForFunction(()=>document.getElementById('xp').textContent==='1234');
      await page.waitForTimeout(400);
      assert.equal(await page.locator('#openQuestionManager').isVisible(),true);
      if(label==='phone-portrait')assert.notEqual(await page.locator('#game').evaluate(el=>getComputedStyle(el).transform),'none','landscape game canvas must return after login');
      assert.deepEqual(errors,[]);
      // Student login uses the same actual app handler and preserves profile.
      await page.reload({waitUntil:'load'});
      await page.evaluate(()=>{for(const k of ['IKIGAI_COSMETICS','IKIGAI_APPROVALS','IKIGAI_EXAM_HISTORY','IKIGAI_DIARY','IKIGAI_TASKS'])window[k]=undefined});
      await page.locator('#ikPwaSplash').waitFor({state:'detached'});
      await page.locator('#studentEmail').fill('student@example.invalid');
      await page.locator('#studentPassword').fill('fixture-password');
      await page.locator('#studentSignIn').click();
      await page.locator('#login').waitFor({state:'hidden'});
      assert.equal(await page.locator('#openQuestionManager').isVisible(),false);
      console.log('PASS',label,': teacher/student login, invalid password, approval guard, profile; stable keyboard and orientation');
      await context.close();
    }
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>server.close());
