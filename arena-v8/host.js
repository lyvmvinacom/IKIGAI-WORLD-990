/* The arena reuses the approved World session; no password or token is copied into the iframe. */
(()=>{'use strict';
 let root=null,frame=null,hooks=null,previous=null,oldInert=false;
 const names=new Set(['ikigai_arena_access','ikigai_arena_context','ikigai_arena_create','ikigai_arena_join','ikigai_arena_send','ikigai_arena_poll']);
 function context(){return hooks?.context?.()}
 function permitted(){const c=context();return !!(root&&c?.client&&c?.user&&!c.user.is_anonymous&&c.approved&&c.profileLoaded)}
 async function request(name,args={}){
  if(!permitted()||!names.has(name))throw Error('AUTH_REQUIRED');
  const {data,error}=await context().client.rpc(name,args);if(error)throw error;return data;
 }
 function close(){
  if(!root)return;
  try{frame.contentWindow?.postMessage({type:'ikigai-arena-unmount'},location.origin)}catch{}
  const done=hooks?.onClose;root.remove();root=null;frame=null;
  const game=document.getElementById('game');if(game)game.inert=oldInert;
  window.IKIGAI_AUDIO?.resume?.();document.body.classList.remove('ikigai-arena-open');
  hooks=null;done?.();previous?.focus?.();
 }
 function open(options){
  if(root){frame?.focus();return}
  hooks=options;if(!options.context?.().user)throw Error('AUTH_REQUIRED');
  previous=document.activeElement;const game=document.getElementById('game');oldInert=game?.inert||false;
  root=document.createElement('section');root.id='ikigai-arena-overlay';root.setAttribute('aria-label','Đấu trường IKIGAI');
  root.style.cssText='position:fixed;inset:0;z-index:9998;background:#090e20;width:100%;height:100dvh';
  frame=document.createElement('iframe');frame.src='arena-v8/index.html?v=arena-hours-20261201-1';frame.title='Đấu trường IKIGAI · N5/N4';frame.allow='autoplay; fullscreen';
  frame.style.cssText='display:block;width:100%;height:100%;border:0';
  root.append(frame);document.body.append(root);if(game)game.inert=true;
  document.body.classList.add('ikigai-arena-open');window.IKIGAI_AUDIO?.suspend?.();frame.focus();
 }
 window.IKIGAI_ARENA_GATE=Object.freeze({
  request,close,
  async equipWeapon(id){
   if(!permitted()||!/^WPN00[1-5]$/.test(id))throw Error('AUTH_REQUIRED');
   await window.IKIGAI_SHOP.equip('weapon',id==='WPN001'?null:id);
   return request('ikigai_arena_context');
  }
 });
 window.IKIGAI_ARENA=Object.freeze({open,close,get active(){return !!root}});
})();