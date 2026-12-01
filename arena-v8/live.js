/* Production transport and account appearance adapter for the tested arena renderer. */
const LIVE_WEAPONS=[{"id":"WPN001","kind":"weapon","name":"AK47","price":0,"rarity":"R","published":true,"default":true,"index":0,"art":"ak"},{"id":"WPN002","kind":"weapon","name":"Lu gạch","price":3000,"rarity":"R","published":true,"index":1,"art":"jar"},{"id":"WPN003","kind":"weapon","name":"Pháo","price":5000,"rarity":"SR","published":true,"index":3,"art":"cannon"},{"id":"WPN004","kind":"weapon","name":"Rìu chiến","price":8000,"rarity":"SSR","published":true,"index":2,"art":"axe"},{"id":"WPN005","kind":"weapon","name":"Boomerang","price":12000,"rarity":"UR","published":true,"index":4,"art":"boom"}];
let liveOwned=new Set([0]),liveSelf=null,liveLooks=[null,null],liveReady=false,liveBusy=false;
const liveGate=(()=>{try{return parent!==window&&parent.location.origin===location.origin?parent.IKIGAI_ARENA_GATE:null}catch{return null}})();
const liveIndex=id=>LIVE_WEAPONS.find(w=>w.id===id)?.index??0;
const liveError=e=>{
 const m=String(e?.message||e),map={AUTH_REQUIRED:'Hãy mở đấu trường từ IKIGAI WORLD sau khi đăng nhập.',ACCOUNT_NOT_APPROVED:'Tài khoản chưa được giáo viên duyệt.',ROOM_NOT_FOUND:'Không tìm thấy phòng hoặc phòng đã đóng.',ROOM_FULL:'Phòng đã đủ hai người.',CANNOT_JOIN_SELF:'Hãy dùng tài khoản khác để vào phòng của bạn.',NOT_OWNED:'Bạn chưa sở hữu vũ khí này.',STUDENT_REQUIRED:'Tài khoản này chỉ dùng AK mặc định.',ARENA_CLOSED:'Đấu trường đang đóng cửa. Hãy xem lịch mở cửa bên dưới.'};
 return Object.entries(map).find(([key])=>m.includes(key))?.[1]||'Chưa đồng bộ được. Kiểm tra kết nối rồi thử lại.';
};
async function arenaRpc(name,args={}){if(!liveGate)throw Error('AUTH_REQUIRED');try{return await liveGate.request(name,args)}catch(e){if(String(e?.message||e).includes('ARENA_CLOSED'))window.IKIGAI_ARENA_HOURS?.closed();throw e}}
function applyLiveContext(c){
 if(!c?.appearance||!Array.isArray(c.owned))throw Error('INVALID_CONTEXT');
 liveSelf=c.appearance;liveOwned=new Set(c.owned.map(liveIndex));liveOwned.add(0);
 selectedWeapon=liveIndex(liveSelf.weapon_id);$('player-name').value=liveSelf.name||'Học viên IKIGAI';
 const preview=$('live-preview-character'),source=appearanceSources(liveSelf).char;preview.src=source;normalizeArenaArt(source).then(src=>{if(appearanceSources(liveSelf).char===source)preview.src=src});
 $('player-name').readOnly=true;$('show-pet').checked=!!liveSelf.pet_id;$('show-pet').disabled=true;
}
function rememberAuthor(msg){
 if(!msg?.author)return;
 liveLooks[role==='guest'?0:1]=msg.author;
}
async function chooseLiveWeapon(index){
 if(liveBusy||!liveOwned.has(index)||index===selectedWeapon)return;
 liveBusy=true;renderWeapons();updateStart();
 try{const item=LIVE_WEAPONS.find(w=>w.index===index);applyLiveContext(await liveGate.equipWeapon(item.id));
  if(channel?.readyState==='open'){if(role==='guest')send({type:'ready',weapon:selectedWeapon,name:ownName(),pet:ownPet()});else sendLobby()}
 }catch(e){$('weapon-description').textContent=liveError(e)}
 finally{liveBusy=false;renderWeapons();updateStart()}
}
const normalArt=new Map();
function normalizeArenaArt(src,pet=false){
 const key=src+(pet?':pet':'');if(normalArt.has(key))return normalArt.get(key);
 const pending=new Promise(resolve=>{
  const img=new Image();img.onload=()=>{try{
   const ratio=384/Math.max(img.naturalWidth,img.naturalHeight),w=Math.max(1,Math.round(img.naturalWidth*ratio)),h=Math.max(1,Math.round(img.naturalHeight*ratio)),c=document.createElement('canvas');c.width=w;c.height=h;
   const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,w,h);
   const pixels=g.getImageData(0,0,w,h).data;let left=w,top=h,right=-1,bottom=-1;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]>24){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
   if(right<left){resolve(src);return}
   const cw=right-left+1,ch=bottom-top+1,out=document.createElement('canvas');
   const fit=(pet?256:512)/Math.max(cw,ch);out.width=Math.max(1,Math.round(cw*fit));out.height=Math.max(1,Math.round(ch*fit));
   out.getContext('2d').drawImage(c,left,top,cw,ch,0,0,out.width,out.height);resolve(out.toDataURL('image/webp',.92));
  }catch{resolve(src)}};img.onerror=()=>resolve(src);img.src=src;
 });
 normalArt.set(key,pending);if(normalArt.size>24)normalArt.delete(normalArt.keys().next().value);return pending;
}
function appearanceSources(a){
 if(!a)return null;
 const char=/^VIP\d{3}$/.test(a.character_id||'')?'../shop/sprites/'+a.character_id+'.png':'../assets/characters/gunny_'+(a.gender==='female'?'f':'m')+'_'+Math.max(0,Math.min(4,Number(a.avatar)||0))+'.png';
 const pet=/^PET\d{3}$/.test(a.pet_id||'')?'../shop/sprites/'+a.pet_id+'.png':null;
 return {char,pet};
}
function paintLiveIdentities(){
 if(!current)return;
 const match=current.match;
 for(let i=0;i<2;i++){
  const a=current.appearances?.[i];if(!a)continue;
  const sources=appearanceSources(a),sprite=$('fighter-'+i).querySelector('.sprite'),pet=$('pet-'+i);
  if(sprite.dataset.liveSource!==sources.char){sprite.dataset.liveSource=sources.char;sprite.src=sources.char;normalizeArenaArt(sources.char).then(src=>{if(current?.match===match)sprite.src=src})}
  pet.hidden=!sources.pet;
  if(sources.pet&&pet.dataset.liveSource!==sources.pet){pet.dataset.liveSource=sources.pet;pet.src=sources.pet;normalizeArenaArt(sources.pet,true).then(src=>{if(current?.match===match)pet.src=src})}
  const wi=current.weapons[i];if($('held-'+i).dataset.liveIndex!==String(wi)){
   $('held-'+i).innerHTML=weaponHTML(wi);$('held-'+i).dataset.liveIndex=String(wi);
   $('held-'+i).classList.toggle('throwable',[1,2,4].includes(wi));
  }
  $('held-'+i).dataset.weapon=WEAPONS[wi].id;
 }
}
function onlineChannel(session){
 let closed=false,after=0,queue=Promise.resolve(),failures=0,timer=null;
 const dc={readyState:'open',
  send(raw){queue=queue.then(()=>{if(!closed)return arenaRpc('ikigai_arena_send',{p_room:session.room,p_message:JSON.parse(raw)})}).catch(e=>{if(!closed){setStatus(liveError(e));if(battleActive)lostConnection()}})},
  close(){if(closed)return;closed=true;clearTimeout(timer);dc.readyState='closed';arenaRpc('ikigai_arena_send',{p_room:session.room,p_message:{type:'leave'}}).catch(()=>{})}
 };
 channel=dc;
 const poll=async()=>{if(closed)return;try{
  const result=await arenaRpc('ikigai_arena_poll',{p_room:session.room,p_after:after});if(closed)return;
  failures=0;for(const e of result.events||[]){after=Math.max(after,e.seq);receive(e.data)}
  if(result.closed){closed=true;dc.readyState='closed';if(battleActive)lostConnection();else setStatus('Phòng đã đóng. Tạo phòng mới để chơi tiếp.');return}
 }catch(e){if(closed)return;if(++failures>=5){closed=true;dc.readyState='closed';setStatus(liveError(e));if(battleActive)lostConnection();return}}
 timer=setTimeout(poll,document.hidden?1400:450)};poll();return dc;
}
async function startOnline(join){
 if(!liveReady||liveBusy||!window.IKIGAI_ARENA_HOURS?.canPlay())return;
 closePeer();role=join?'guest':'host';me=join?1:0;peerReady=false;$('lan-create').disabled=true;$('lan-join').disabled=true;
 try{
  const session=await arenaRpc(join?'ikigai_arena_join':'ikigai_arena_create',join?{p_room:$('lan-code').value.trim()}:{});
  liveLooks=session.appearances||[liveSelf,null];liveSelf=liveLooks[me]||liveSelf;selectedWeapon=liveIndex(liveSelf.weapon_id);onlineChannel(session);
  $('lan-room').textContent='PHÒNG '+session.room+(join?' · Chờ chủ phòng':' · Gửi 6 số cho bạn chơi');
  $('signal-ui').hidden=true;$('disconnect').hidden=false;$('create-room').disabled=true;$('join-room').disabled=true;
  if(join){send({type:'ready',weapon:selectedWeapon,name:ownName(),pet:ownPet()});setStatus('Đã vào phòng. Đang nhận map từ chủ phòng...',true)}
  else setStatus('Phòng đã tạo. Chờ bạn chơi nhập mã '+session.room+'.',true);
 }catch(e){role=null;setStatus(liveError(e))}
 finally{$('lan-create').disabled=false;$('lan-join').disabled=false;updateStart()}
}
$('lan-create').onclick=()=>startOnline(false);$('lan-join').onclick=()=>startOnline(true);
$('world-back').onclick=async()=>{send({type:'leave'});closePeer();clearWork();arenaHours.destroy();await arenaAudio.destroy();liveGate?.close()};
addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.type==='ikigai-arena-unmount'){closePeer();clearWork();arenaHours.destroy();arenaAudio.destroy()}});
addEventListener('pagehide',()=>{arenaHours.destroy();arenaAudio.destroy()});
let liveMapsRendered=false;
function stopForHours(){
 liveReady=false;battleActive=false;clearWork();resetSocial();closePeer();duel=null;current=null;
 arenaAudio.leaveMap();document.body.classList.remove('in-battle');
 for(const id of ['worlds','loadout','battle','exit'])$(id).hidden=true;
 $('result-dialog').close();$('rules-dialog').close();updateStart();
}
function displayHours(access,message){
 const allowed=!!access?.allowed&&!message;
 const format=value=>new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'}).format(new Date(value));
 $('arena-hours-closed').hidden=allowed;
 $('arena-hours-status').textContent=allowed?(access.teacher?'Giáo viên · Đấu trường mở không giới hạn.':'Đang mở · Đóng lúc '+format(access.closes_at)+' · Giờ Việt Nam'):'Giờ Việt Nam · Thứ 2–7: 17:00–19:00 và 22:00–07:00 hôm sau · Chủ nhật: cả ngày';
 $('arena-hours-message').textContent=message||'Đấu trường đang đóng cửa.';
 $('arena-hours-next').textContent=access?.next_open_at?'Mở lại lúc '+format(access.next_open_at)+' (giờ Việt Nam).':'';
 if(!allowed)for(const id of ['worlds','loadout','battle','exit'])$(id).hidden=true;
}
const arenaHours=window.IKIGAI_CREATE_ARENA_HOURS({
 request:()=>arenaRpc('ikigai_arena_access'),onChange:displayHours,onClose:stopForHours,
 async onOpen(){
  applyLiveContext(await arenaRpc('ikigai_arena_context'));
  if(!arenaHours.canPlay())return;
  liveReady=true;lanAvailable=true;
  WEAPONS[2].tier='SỬ THI';WEAPONS[3].tier='ĐẶC BIỆT';
  $('direct-details').hidden=true;$('lan-ui').hidden=false;
  document.querySelector('.intro p').textContent='Chọn đúng map, sử dụng vũ khí đã trang bị và thi đấu cùng học viên IKIGAI.';
  if(!liveMapsRendered){renderMaps();liveMapsRendered=true}
  $('worlds').hidden=false;renderWeapons();updateStart();
 },
 onError(e){if(/AUTH_REQUIRED|ACCOUNT_NOT_APPROVED|PROFILE_REQUIRED/.test(String(e?.message||e)))$('arena-hours-message').textContent=liveError(e)}
});
window.IKIGAI_ARENA_HOURS=arenaHours;
$('arena-hours-retry').onclick=()=>arenaHours.refresh();
addEventListener('pageshow',()=>arenaHours.refresh());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)arenaHours.refresh()});
arenaHours.refresh();
