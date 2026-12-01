import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../arena-v8/hours.js',import.meta.url),'utf8');
function fixture(){
 let clock=0,id=0,open=true,teacher=false,failing=false,hanging=false,closeAfter=60000,opensAfter=3600000;
 const timers=new Map(),changes=[],counts={open:0,close:0,requests:0};const window={};
 vm.runInNewContext(source,{window,Date,Promise,Error,Number,Math});
 const server=Date.parse('2026-12-01T10:00:00Z');
 const controller=window.IKIGAI_CREATE_ARENA_HOURS({
  async request(){counts.requests++;if(hanging)return new Promise(()=>{});if(failing)throw Error('Network failure');return {allowed:teacher||open,teacher,server_now:new Date(server+clock).toISOString(),closes_at:teacher?null:new Date(server+closeAfter).toISOString(),next_open_at:new Date(server+opensAfter).toISOString()}},
  onOpen(){counts.open++},onClose(){counts.close++},onChange:(...x)=>changes.push(x)
 },{now:()=>clock,setTimeout(fn,ms){timers.set(++id,{fn,at:clock+ms});return id},clearTimeout:id=>timers.delete(id)});
 async function flush(){for(let i=0;i<25;i++)await Promise.resolve()}
 async function advance(ms){const end=clock+ms;while(clock<end){clock=Math.min(end,clock+100);for(const[id,t]of [...timers])if(t.at<=clock){timers.delete(id);t.fn()}await flush()}}
 return {controller,counts,changes,timers,flush,advance,set(value){if('open'in value)open=value.open;if('teacher'in value)teacher=value.teacher;if('failing'in value)failing=value.failing;if('hanging'in value)hanging=value.hanging;if('closeAfter'in value)closeAfter=value.closeAfter;if('opensAfter'in value)opensAfter=value.opensAfter}};
}
test('closed hours block entry and polling automatically opens the lobby later',async()=>{
 const f=fixture();f.set({open:false});await f.controller.refresh();assert.equal(f.controller.canPlay(),false);assert.equal(f.counts.open,0);
 f.set({open:true});await f.advance(15000);assert.equal(f.controller.canPlay(),true);assert.equal(f.counts.open,1);f.controller.destroy();
});
test('the exact server closing boundary ends a match even before the next poll',async()=>{
 const f=fixture();f.set({closeAfter:1000});await f.controller.refresh();assert.equal(f.controller.canPlay(),true);
 await f.advance(999);assert.equal(f.controller.canPlay(),true);f.set({open:false});await f.advance(1);
 assert.equal(f.controller.canPlay(),false);assert.equal(f.counts.close,1);f.controller.destroy();
});
test('the next-opening timestamp triggers a server check before the regular poll',async()=>{
 const f=fixture();f.set({open:false,opensAfter:1000});await f.controller.refresh();f.set({open:true});await f.advance(1000);
 assert.equal(f.controller.canPlay(),true);assert.equal(f.counts.open,1);f.controller.destroy();
});
test('server-verified teachers remain open while the student timetable is closed',async()=>{
 const f=fixture();f.set({open:false,teacher:true});await f.controller.refresh();await f.advance(90000);
 assert.equal(f.controller.canPlay(),true);assert.equal(f.counts.open,1);assert.equal(f.counts.close,0);f.controller.destroy();
});
test('lost connectivity fails closed and a later successful check restores access',async()=>{
 const f=fixture();await f.controller.refresh();f.set({failing:true});await f.advance(15000);
 assert.equal(f.controller.canPlay(),false);assert.equal(f.counts.close,1);
 f.set({failing:false});await f.advance(15000);assert.equal(f.controller.canPlay(),true);f.controller.destroy();
});
test('a hung network request times out instead of locking all future retries',async()=>{
 const f=fixture();f.set({hanging:true});const pending=f.controller.refresh();await f.flush();await f.advance(10000);await pending;
 assert.equal(f.controller.canPlay(),false);f.set({hanging:false});await f.controller.refresh();assert.equal(f.controller.canPlay(),true);f.controller.destroy();
});
test('destroy releases timers and ignores a late refresh',async()=>{
 const f=fixture();await f.controller.refresh();f.controller.destroy();assert.equal(f.timers.size,0);await f.advance(60000);
 assert.equal(f.controller.canPlay(),false);assert.equal(f.counts.requests,1);
});
