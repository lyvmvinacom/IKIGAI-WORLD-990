/* IKIGAI PWA client — no implicit reload, no auth or database modifications. */
(() => {
  "use strict";
  const ROOT=new URL("../",document.currentScript.src);
  const CURRENT="2026.12.01-2";
  const $=id=>document.getElementById(id);
  const standaloneMedia=window.matchMedia("(display-mode: standalone)");
  const installed=()=>standaloneMedia.matches||navigator.standalone===true;
  const ios=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  let prompt=null,registration=null,checking=false;
  const splash=$("ikPwaSplash");
  if(splash){const remove=()=>splash.remove();splash.addEventListener("animationend",e=>{if(e.target===splash)remove()});setTimeout(remove,4000)}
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
