import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../pwa/client.js',import.meta.url),'utf8');
function launch(){
  let now=0,next=0;
  const timers=new Map(),frames=new Map(),events=new Map();
  const splash={isConnected:true,removed:false,style:{setProperty(){}},classList:{add(){},toggle(){}},
    remove(){this.removed=true;this.isConnected=false},cloneNode(){return this},
    querySelector(selector){return selector==='.ik-splash-logo'?logo:{hidden:false,addEventListener(){}}}};
  const logo={complete:true,naturalWidth:1774,decode:()=>Promise.resolve(),addEventListener(){}};
  const listen=(name,fn)=>events.set(name,fn),unlisten=(name,fn)=>{if(events.get(name)===fn)events.delete(name)};
  const document={hidden:false,currentScript:{src:'https://ikigai.invalid/pwa/client.js'},
    getElementById:id=>id==='ikPwaSplash'?splash:null,addEventListener:listen,removeEventListener:unlisten};
  const sandbox={document,URL,Date:class extends Date{static now(){return now}},navigator:{userAgent:'iPhone',platform:'iPhone'},
    window:{isSecureContext:true,matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener:listen,removeEventListener:unlisten},
    requestAnimationFrame:fn=>{frames.set(++next,fn);return next},cancelAnimationFrame:id=>frames.delete(id),
    setTimeout:(fn,delay)=>{timers.set(++next,{at:now+delay,fn});return next},clearTimeout:id=>timers.delete(id),
    fetch:async()=>({ok:true,json:async()=>({release:'2026.12.01-launch-2'})})};
  vm.runInNewContext(source,sandbox);
  return {splash,events,document,
    advance(ms,{paint=false,runTimers=true}={}){now+=ms;
      if(runTimers)for(const[id,t]of [...timers])if(t.at<=now){timers.delete(id);t.fn()}
      if(paint)for(const[id,fn]of [...frames]){frames.delete(id);fn(now)}
    }};
}
const flush=async()=>{for(let i=0;i<5;i++)await Promise.resolve()};

test('login is uncovered even when the intro never receives animation frames',async()=>{
  const app=launch();await flush();app.advance(11999);assert.equal(app.splash.removed,false);
  app.advance(1);assert.equal(app.splash.removed,true);
});
test('returning to an installed app closes a stale intro before timers resume',async()=>{
  const app=launch();await flush();app.document.hidden=true;
  app.advance(13000,{runTimers:false});app.document.hidden=false;app.events.get('pageshow')();
  assert.equal(app.splash.removed,true);
});
test('the normal intro still exits without reaching the emergency timeout',async()=>{
  const app=launch();await flush();
  for(let i=0;i<85;i++)app.advance(100,{paint:true});
  assert.equal(app.splash.removed,true);
});
test('launch parses the login markup before loading the local auth dependency',()=>{
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const head=html.slice(0,html.indexOf('</head>'));
  assert.doesNotMatch(head,/<script\b[^>]*src=["']https?:\/\//i);
  const dependency=html.indexOf('src="vendor/supabase-2.120.0.js"');
  assert.ok(dependency>html.indexOf('id="studentSignIn"'));
  assert.ok(dependency<html.indexOf('src="app.js?'));
  const sandbox={console};
  vm.runInNewContext(fs.readFileSync(new URL('../vendor/supabase-2.120.0.js',import.meta.url),'utf8'),sandbox);
  assert.equal(typeof sandbox.supabase.createClient,'function');
});
