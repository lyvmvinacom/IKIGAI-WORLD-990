/* Shared arena audio: gesture unlock, cached Foley, HTML fallback and quiet map loops. */
(()=>{
 'use strict';
 window.IKIGAI_CREATE_ARENA_AUDIO=function(options={},env={}){
  const win=env.window||window,doc=env.document||document;
  const nav=win.navigator||{};let store=env.storage;try{store=store||win.localStorage}catch{}
  const delay=env.setTimeout||setTimeout,cancel=env.clearTimeout||clearTimeout;
  const Media=env.Audio||win.Audio,request=env.fetch||win.fetch?.bind(win);
  const clips=options.clips||{},tracks=options.tracks||[];
  const read=(key,fallback)=>{try{const v=store?.getItem(key);return v===null||v===undefined?fallback:v!=='false'}catch{return fallback}};
  const save=(key,value)=>{try{store?.setItem(key,String(value))}catch{}};
  let sfx=read('ikigaiArenaSfxEnabled',true),music=read('ikigaiArenaMusicEnabled',read('ikigaiMusicEnabled',true));
  let ctx=null,fxGain=null,musicGain=null,compressor=null,map=-1,musicSource=null,activeTrack=-1;
  let musicError='',disposed=false,unlocked=false,blocked=false,resumeFailures=0,duckTimer=null,epoch=0,resuming=null;
  const buffers=new Map(),decoding=new Map(),musicBuffers=new Map(),musicJobs=new Map(),voices=new Set(),pool=[];
  const visible=()=>!doc.hidden&&!disposed;
  const notify=()=>options.onState?.({sfx,music,ready:unlocked,blocked,decoded:buffers.size,total:Object.keys(clips).length,map,playing:activeTrack,musicError});
  function bytes64(s){
   const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',out=new Uint8Array(Math.floor(s.length*3/4)-(s.endsWith('==')?2:s.endsWith('=')?1:0));
   let bits=0,value=0,pos=0;for(const ch of s){const n=abc.indexOf(ch);if(n<0)continue;value=(value<<6)|n;bits+=6;if(bits>=8){bits-=8;out[pos++]=(value>>bits)&255}}
   return out;
  }
  // An actually silent WAV unlocks media elements without playing a weapon at entry.
  const silent=(()=>{const b=new Uint8Array(1644),v=new DataView(b.buffer),write=(at,s)=>{for(let i=0;i<s.length;i++)b[at+i]=s.charCodeAt(i)};
   write(0,'RIFF');v.setUint32(4,1636,true);write(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);write(36,'data');v.setUint32(40,1600,true);
   const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let encoded='';for(let i=0;i<b.length;i+=3){const n=(b[i]<<16)|((b[i+1]||0)<<8)|(b[i+2]||0);encoded+=abc[n>>>18]+abc[(n>>>12)&63]+(i+1<b.length?abc[(n>>>6)&63]:'=')+(i+2<b.length?abc[n&63]:'=')}return 'data:audio/wav;base64,'+encoded;
  })();
  function decode(ac,data){return new Promise((resolve,reject)=>{try{const p=ac.decodeAudioData(data,resolve,reject);p?.then(resolve,reject)}catch(e){reject(e)}})}
  function stopMusic(){
   epoch++;if(musicSource){try{musicSource.stop()}catch{}try{musicSource.disconnect()}catch{}musicSource=null}activeTrack=-1;
  }
  function stopSfx(){
   for(const v of [...voices]){try{v.source.stop()}catch{}v.cleanup()}
   for(const v of pool){v.token++;v.node.pause();v.busy=false}
  }
  function context(){
   if(disposed)return null;
   try{
    if(!ctx||ctx.state==='closed'){
     const AC=win.AudioContext||win.webkitAudioContext;if(!AC)return null;
     ctx=new AC({latencyHint:'interactive'});fxGain=ctx.createGain();fxGain.gain.value=sfx?.62:0;
     compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-10;compressor.knee.value=8;compressor.ratio.value=12;compressor.attack.value=.002;compressor.release.value=.16;
     fxGain.connect(compressor);compressor.connect(ctx.destination);
     musicGain=ctx.createGain();musicGain.gain.value=.13;musicGain.connect(ctx.destination);
     ctx.addEventListener?.('statechange',()=>{if(ctx?.state==='running'){blocked=false;playMap()}else if(visible()&&unlocked){blocked=true}notify()});
    }
    return ctx;
   }catch{blocked=true;return null}
  }
  function warm(ac){
   if(!ac)return Promise.resolve();
   return Promise.all(Object.entries(clips).filter(([key])=>!buffers.has(key)).map(([key,src])=>{
    if(!decoding.has(key)){const p=decode(ac,bytes64(src).buffer).then(b=>{if(!disposed)buffers.set(key,b)}).catch(()=>{}).finally(()=>decoding.delete(key));decoding.set(key,p)}
    return decoding.get(key);
   })).then(notify);
  }
  function prime(){
   if(!Media||disposed||!visible())return;
   if(!pool.length)for(let i=0;i<6;i++){const node=new Media();node.preload='auto';node.setAttribute?.('playsinline','');pool.push({node,token:0,busy:false,primed:false})}
   for(const v of pool){if(v.primed||v.busy)continue;v.node.src=silent;v.node.volume=1;const token=++v.token;
    try{Promise.resolve(v.node.play()).then(()=>{v.primed=true;if(v.token===token){v.node.pause();v.node.currentTime=0}}).catch(()=>{})}catch{}
   }
  }
  function unlock(){
   if(disposed||!visible()||(!sfx&&!music))return Promise.resolve();
   unlocked=true;try{if(nav.audioSession)nav.audioSession.type='playback'}catch{}
   // A gesture is required separately inside the iframe; the parent click cannot unlock it.
   prime();
   if(ctx?.state==='interrupted'&&resumeFailures>=2){
    const old=ctx;stopSfx();stopMusic();ctx=null;try{Promise.resolve(old.close()).catch(()=>{})}catch{}
   }
   const ac=context();warm(ac);
   if(!ac){blocked=true;notify();return Promise.resolve()}
   if(ac.state==='running'){resumeFailures=0;blocked=false;playMap();notify();return Promise.resolve()}
   if(resuming)return resuming;
   try{
    const zero=ac.createBufferSource();zero.buffer=ac.createBuffer(1,1,ac.sampleRate||44100);zero.connect(ac.destination);zero.onended=()=>zero.disconnect();zero.start(0);
    let resumeTimer;const resumed=Promise.resolve(ac.resume());
    const timeout=new Promise(resolve=>{resumeTimer=delay(resolve,900)});
    resuming=Promise.race([resumed,timeout]).then(()=>{if(disposed||ac!==ctx)return;if(ac.state==='running'){resumeFailures=0;blocked=false;playMap()}else{resumeFailures++;blocked=true}}).catch(()=>{resumeFailures++;blocked=true}).finally(()=>{cancel(resumeTimer);resuming=null;notify()});
   }catch{blocked=true;notify();return Promise.resolve()}
   return resuming;
  }
  function fallback(key,volume){
   if(!visible()||!sfx||!clips[key])return false;
   if(!pool.length){blocked=true;notify();return false}
   const v=pool.find(v=>!v.busy)||pool[0];v.node.pause();const token=++v.token;v.busy=true;
   v.node.src='data:audio/mpeg;base64,'+clips[key];v.node.volume=Math.min(1,.62*volume);
   v.node.onended=()=>{if(v.token===token)v.busy=false};
   try{Promise.resolve(v.node.play()).then(()=>{blocked=false;notify()}).catch(()=>{if(v.token===token)v.busy=false;blocked=true;notify()});return true}catch{v.busy=false;blocked=true;notify();return false}
  }
  function playClip(key,volume=1,pan=0,seconds=0){
   if(!sfx||!visible())return false;
   const ac=context(),buffer=buffers.get(key);
   if(!ac||ac.state!=='running'||!buffer)return fallback(key,volume);
   try{
    if(voices.size>=16){const first=[...voices][0];try{first.source.stop()}catch{}first.cleanup()}
    const source=ac.createBufferSource(),gain=ac.createGain();source.buffer=buffer;source.playbackRate.value=1+(Math.random()-.5)*.042;
    const length=Math.min(buffer.duration/source.playbackRate.value,seconds||10),t=ac.currentTime;
    gain.gain.setValueAtTime(volume,t);gain.gain.setValueAtTime(volume,t+Math.max(0,length-.045));gain.gain.linearRampToValueAtTime(0,t+length);
    source.connect(gain);const panner=ac.createStereoPanner?.();if(panner){panner.pan.value=pan;gain.connect(panner);panner.connect(fxGain)}else gain.connect(fxGain);
    let ended=false;const voice={source,cleanup(){if(ended)return;ended=true;voices.delete(voice);try{source.disconnect();gain.disconnect();panner?.disconnect()}catch{}}};
    source.onended=voice.cleanup;voices.add(voice);source.start(t);source.stop(t+length+.01);return true;
   }catch{return fallback(key,volume)}
  }
  async function loadMap(index,ac){
   if(musicBuffers.has(index))return musicBuffers.get(index);
   if(!request||!tracks[index])throw Error('MUSIC_UNAVAILABLE');
   if(!musicJobs.has(index)){const job=(async()=>{
    const response=await request(tracks[index].src,{credentials:'same-origin'});if(!response.ok)throw Error('MUSIC_HTTP_'+response.status);
    const b=await decode(ac,await response.arrayBuffer());if(disposed)return b;
    musicBuffers.set(index,b);for(const key of musicBuffers.keys())if(musicBuffers.size>2&&key!==map)musicBuffers.delete(key);
    return b;
   })().finally(()=>musicJobs.delete(index));musicJobs.set(index,job)}
   return musicJobs.get(index);
  }
  function playMap(){
   if(!music||!unlocked||!visible()||!tracks[map]||activeTrack===map)return;
   const ac=context();if(!ac||ac.state!=='running')return;
   const selected=map,token=epoch;
   loadMap(selected,ac).then(buffer=>{
    if(disposed||ac!==ctx||token!==epoch||map!==selected||!music||!visible()||activeTrack===selected||ac.state!=='running')return;
    const source=ac.createBufferSource();source.buffer=buffer;source.loop=true;source.connect(musicGain);
    musicGain.gain.cancelScheduledValues(ac.currentTime);musicGain.gain.setValueAtTime(0,ac.currentTime);musicGain.gain.linearRampToValueAtTime(.13,ac.currentTime+.8);
    musicError='';musicSource=source;activeTrack=selected;source.start();notify();
   }).catch(()=>{if(map===selected&&!disposed){musicError='Chưa tải được nhạc map. Chạm nút Nhạc để thử lại.';options.onMusicError?.(tracks[selected].name);notify()}});
  }
  function setMap(index){if(!Number.isInteger(index)||!tracks[index])return;if(map!==index){stopMusic();map=index;musicError=''}playMap();notify()}
  function leaveMap(){stopMusic();map=-1;cancel(duckTimer);notify()}
  function setSfx(value){sfx=!!value;save('ikigaiArenaSfxEnabled',sfx);if(fxGain&&ctx)fxGain.gain.setTargetAtTime(sfx?.62:0,ctx.currentTime,.012);if(!sfx)stopSfx();else unlock();notify()}
  function setMusic(value){music=!!value;save('ikigaiArenaMusicEnabled',music);if(!music)stopMusic();else unlock();notify()}
  function duck(ms=2200){
   if(!musicGain||!ctx||!music)return;cancel(duckTimer);
   musicGain.gain.cancelScheduledValues(ctx.currentTime);musicGain.gain.setTargetAtTime(.045,ctx.currentTime,.045);
   duckTimer=delay(()=>{if(ctx&&musicGain&&music)musicGain.gain.setTargetAtTime(.13,ctx.currentTime,.22)},ms);
  }
  const gesture=()=>{if(visible())unlock()};
  const visibility=()=>{if(doc.hidden){stopSfx();stopMusic();cancel(duckTimer);try{Promise.resolve(ctx?.suspend()).catch(()=>{})}catch{}}else if(unlocked)unlock()};
  const bindings=['pointerdown','pointerup','touchend','click','keydown'];
  bindings.forEach(type=>doc.addEventListener(type,gesture,{capture:true,passive:true}));
  doc.addEventListener('visibilitychange',visibility);
  win.addEventListener?.('pageshow',visibility);
  function destroy(){if(disposed)return;disposed=true;stopSfx();stopMusic();cancel(duckTimer);bindings.forEach(type=>doc.removeEventListener(type,gesture,true));doc.removeEventListener('visibilitychange',visibility);win.removeEventListener?.('pageshow',visibility);for(const v of pool){v.node.removeAttribute?.('src');v.node.load?.()}musicBuffers.clear();buffers.clear();try{let timeout;const closing=Promise.resolve(ctx?.close()).catch(()=>{});return Promise.race([closing,new Promise(resolve=>{timeout=delay(resolve,500)})]).finally(()=>cancel(timeout))}catch{return Promise.resolve()}}
  notify();
  return Object.freeze({unlock,playClip,context,stopSfx,setSfx,setMusic,setMap,leaveMap,duck,destroy,
   get sfxEnabled(){return sfx},get musicEnabled(){return music},
   inspect:()=>({sfx,music,unlocked,blocked,decoded:buffers.size,map,activeTrack,voices:voices.size,contextState:ctx?.state||'none'})});
 };
})();
