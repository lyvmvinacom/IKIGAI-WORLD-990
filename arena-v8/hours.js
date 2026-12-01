/* Server-authoritative hours with short monotonic leases; never use the device's calendar. */
(()=>{'use strict';
 window.IKIGAI_CREATE_ARENA_HOURS=function(options,env={}){
  const now=env.now||(()=>performance.now()),later=env.setTimeout||setTimeout,cancel=env.clearTimeout||clearTimeout;
  let state=null,deadline=0,poll=null,expiry=null,pending=null,disposed=false,playing=false;
  function lock(message){const hadAccess=playing;playing=false;deadline=0;if(hadAccess)options.onClose?.();options.onChange?.(state,message||'Đấu trường đang đóng cửa.');}
  function canPlay(){if(playing&&now()<deadline)return true;if(playing){lock('Đã hết giờ mở đấu trường.');refresh()}return false}
  function queue(){cancel(poll);if(!disposed)poll=later(refresh,15000)}
  async function bounded(task){let timer;try{return await Promise.race([Promise.resolve().then(task),new Promise((_,reject)=>{timer=later(()=>reject(Error('ARENA_ACCESS_TIMEOUT')),10000)})])}finally{cancel(timer)}}
  async function refresh(){
   if(disposed)return;if(pending)return pending;
   const requested=now();
   pending=(async()=>{
    try{
     const access=await bounded(options.request);if(disposed)return;
     if(typeof access?.allowed!=='boolean'||typeof access.teacher!=='boolean'||!Number.isFinite(Date.parse(access.server_now)))throw Error('INVALID_ARENA_ACCESS');
     const closing=access.teacher?Infinity:Date.parse(access.closes_at)-Date.parse(access.server_now);
     if(access.allowed&&!(closing>0))throw Error('INVALID_ARENA_CLOSING');
     state=access;cancel(expiry);
     if(!access.allowed){
      lock();const untilOpen=Date.parse(access.next_open_at)-Date.parse(access.server_now);
      if(Number.isFinite(untilOpen)&&untilOpen>0)expiry=later(refresh,Math.max(50,untilOpen));
      return;
     }
     deadline=Math.min(requested+30000,requested+closing);
     if(now()>=deadline){lock('Đang kiểm tra lại giờ mở cửa…');return}
     const newlyOpen=!playing;playing=true;options.onChange?.(state,'');
     expiry=later(()=>{if(!disposed){lock('Đã hết giờ mở cửa hoặc chưa xác minh được lịch mới.');refresh()}},Math.max(0,deadline-now()));
     if(newlyOpen)await bounded(()=>options.onOpen?.());
    }catch(error){if(!disposed){lock(error?.message==='ARENA_CLOSED'?'Đấu trường đang đóng cửa.':'Chưa xác minh được lịch mở cửa. Kiểm tra mạng rồi thử lại.');options.onError?.(error)}}
    finally{pending=null;queue()}
   })();return pending;
  }
  function closed(){lock('Đấu trường đã hết giờ mở cửa.');refresh()}
  function destroy(){disposed=true;cancel(poll);cancel(expiry);playing=false;deadline=0}
  return Object.freeze({refresh,canPlay,closed,destroy,get access(){return state}});
 };
})();
