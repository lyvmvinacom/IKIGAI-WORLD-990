/* IKIGAI PWA client — no implicit reload, no auth or database modifications. */
(() => {
  "use strict";
  const ROOT=new URL("../",document.currentScript.src);
  const CURRENT="2026.12.01-arena-hours-1";
  const $=id=>document.getElementById(id);
  const standaloneMedia=window.matchMedia("(display-mode: standalone)");
  const installed=()=>standaloneMedia.matches||navigator.standalone===true;
  const ios=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  let prompt=null,registration=null,checking=false;
  const splashTemplate=$("ikPwaSplash")?.cloneNode(true);
  let closeIntro=null;
  function playIntro(){
    closeIntro?.();
    if(!splashTemplate)return;
    const splash=$("ikPwaSplash")||splashTemplate.cloneNode(true);
    if(!splash.isConnected)document.body.append(splash);
    const logo=splash.querySelector(".ik-splash-logo");
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold=3000;
    const changeAt=(reduced?250:650)+hold;
    const exitAt=changeAt+(reduced?250:850)+hold;
    const finishAt=exitAt+350;
    splash.style.setProperty('--ik-intro-duration',finishAt+'ms');
    let frame=0,last=null,elapsed=0,closed=false,starting=false,watchdog=null;
    const openedAt=Date.now();
    const paused=()=>{last=null;splash.classList.toggle("ik-intro-paused",document.hidden)};
    const remove=()=>{
      closed=true;clearTimeout(watchdog);cancelAnimationFrame(frame);splash.remove();
      document.removeEventListener("visibilitychange",resume);
      window.removeEventListener("pageshow",resume);
      if(closeIntro===remove)closeIntro=null;
    };
    const resume=()=>{
      if(!document.hidden&&Date.now()-openedAt>=12000){remove();return}
      paused();
    };
    closeIntro=remove;
    // Installed iOS apps may restore without delivering animation frames.
    // Access to login must not depend on the animation loop completing.
    watchdog=setTimeout(remove,12000);
    splash.querySelector(".ik-intro-skip")?.addEventListener("click",remove);
    document.addEventListener("visibilitychange",resume);
    window.addEventListener("pageshow",resume);
    function tick(now){
      if(closed)return;
      if(!document.hidden){
        if(last!==null)elapsed+=now-last;
        last=now;
        if(elapsed>=changeAt)splash.classList.add("ik-intro-world");
        if(elapsed>=exitAt)splash.classList.add("ik-intro-exit");
        if(elapsed>=finishAt){remove();return}
      }else last=null;
      frame=requestAnimationFrame(tick);
    }
    function start(){
      if(closed||starting)return;
      starting=true;paused();
      // Start after decoding and two painted frames, not during HTML parsing.
      // iOS can spend most of a CSS-only intro loading the rest of the page.
      frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
        if(closed)return;
        splash.classList.add("ik-intro-running");
        frame=requestAnimationFrame(tick);
      })});
    }
    const fallback=()=>{if(closed)return;logo.hidden=true;splash.querySelector(".ik-intro-logo-fallback").hidden=false};
    logo.addEventListener("error",fallback,{once:true});
    const decoded=logo.decode?logo.decode().catch(()=>{if(logo.complete&&!logo.naturalWidth)fallback()}):Promise.resolve();
    Promise.race([decoded,new Promise(resolve=>setTimeout(resolve,1500))]).then(start);
  }
  playIntro();
  $("ikPwaReplay")?.addEventListener("click",playIntro);
  function syncInstall(){
    for(const id of ["ikPwaInstallLogin","ikPwaInstallSettings"]){const e=$(id);if(e)e.hidden=installed()}
    if($("ikPwaMode"))$("ikPwaMode").textContent=installed()?"Chế độ ứng dụng PWA":"Chế độ trình duyệt";
  }
  function status(message){if($("ikPwaStatus"))$("ikPwaStatus").textContent=message}
  function installHint(message){if($("ikPwaLoginHint"))$("ikPwaLoginHint").textContent=message;status(message)}
  window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();prompt=e;syncInstall()});
  window.addEventListener("appinstalled",()=>{prompt=null;syncInstall();installHint("Đã nhận thông báo cài đặt từ trình duyệt.")});
  if(standaloneMedia.addEventListener)standaloneMedia.addEventListener("change",syncInstall);
  async function install(){
    if(installed())return;
    if(prompt){const p=prompt;prompt=null;try{await p.prompt();const result=await p.userChoice;if(result.outcome==="accepted")installHint("Đã xác nhận cài đặt. Hãy mở biểu tượng IKIGAI WORLD trên màn hình chính.")}catch(e){installHint("Mở menu trình duyệt để cài đặt ứng dụng.")}return}
    installHint(ios()?"Mở bằng Safari → nút Chia sẻ → Thêm vào MH chính → bật Mở dưới dạng ứng dụng web nếu có → Thêm.":"Mở bằng Chrome/Edge → menu ⋮ → Cài đặt ứng dụng hoặc Thêm vào màn hình chính.");
  }
  for(const id of ["ikPwaInstallLogin","ikPwaInstallSettings"])$(id)?.addEventListener("click",install);
  syncInstall();
  async function check(manual=false){
    if(checking)return;checking=true;
    if(manual)status("Đang kiểm tra máy chủ…");
    try{
      const url=new URL("pwa/version.json",ROOT);url.searchParams.set("_",String(Date.now()));
      const response=await fetch(url,{cache:"no-store",credentials:"same-origin"});
      if(!response.ok)throw Error("HTTP "+response.status);
      const data=await response.json();
      if(registration){try{await registration.update()}catch(e){/* network status already checked */}}
      if(data.release!==CURRENT)status("Có phiên bản "+data.release+". Khi về bản đồ, chọn Tải lại phiên bản.");
      else if(registration?.waiting)status("Có thành phần PWA mới. Đóng các cửa sổ game rồi mở lại để áp dụng.");
      else if(manual)status("Máy chủ đã phản hồi. Phiên bản PWA: "+data.pwa+" · "+data.release+".");
    }catch(e){if(manual)status("Không kiểm tra được bản mới. Hãy kiểm tra kết nối mạng.")}
    finally{checking=false}
  }
  $("ikPwaCheck")?.addEventListener("click",()=>check(true));
  function visible(el){return !!el&&!el.hidden&&getComputedStyle(el).display!=="none"&&getComputedStyle(el).visibility!=="hidden"}
  $("ikPwaReload")?.addEventListener("click",()=>{
    const safe=visible($("mapScene"))&&!visible($("roomScene"))&&!visible($("activity"))&&!visible($("jftPractice"))&&!visible($("ik-shop-overlay"))&&!visible($("worldLeaderboard"))&&!visible($("learningDiary"))&&!visible($("accountApproval"))&&!visible($("teacherExamHistory"))&&!visible($("placeModal"))&&!visible($("login"));
    if(!safe){status("Hãy hoàn thành bài học/bài thi và trở về bản đồ trước khi cập nhật.");return}
    if(!window.confirm("Tải lại IKIGAI WORLD? Hãy chắc chắn bạn đã hoàn thành và lưu mọi hoạt động."))return;
    const url=new URL(location.href);url.searchParams.set("refresh",String(Date.now()));location.replace(url.href);
  });
  if("serviceWorker" in navigator&&window.isSecureContext){
    navigator.serviceWorker.register(new URL("sw.js",ROOT),{scope:ROOT.pathname,updateViaCache:"none"}).then(reg=>{registration=reg;check(false)}).catch(()=>status("Chưa đăng ký được PWA. Website vẫn hoạt động bình thường."));
  }else check(false);
  let lastCheck=0;
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-lastCheck>60000){lastCheck=Date.now();check(false)}});
})();
