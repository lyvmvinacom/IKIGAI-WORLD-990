/* IKIGAI WORLD PWA 1.0.0 — deliberately network-first, no stored student data. */
"use strict";
const SCOPE=new URL(self.registration.scope);
const rootPaths=new Set([SCOPE.pathname,new URL("index.html",SCOPE).pathname]);
self.addEventListener("install",()=>{/* No precache or automatic skipWaiting. */});
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
  const req=event.request;
  if(req.method!=="GET")return;
  const url=new URL(req.url);
  if(url.origin!==SCOPE.origin||!url.pathname.startsWith(SCOPE.pathname)||req.headers.has("authorization")||req.headers.has("range"))return;
  if(req.mode==="navigate"&&rootPaths.has(url.pathname)){
    event.respondWith(fetch(req,{cache:"no-store"}).catch(()=>new Response('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IKIGAI WORLD</title><body style="font-family:system-ui;background:#eaf7f8;color:#17313b;text-align:center;padding:15vh 20px"><h1>IKIGAI WORLD</h1><p>IKIGAI EDUCATION</p><p>Ứng dụng cần kết nối Internet để đồng bộ bài học và điểm thi.</p><a href="'+SCOPE.pathname+'" style="color:#087e80;font-weight:bold">Thử lại</a></body></html>',{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
    return;
  }
  if(req.destination==="script"||req.destination==="style"||url.pathname.endsWith("/pwa/version.json")){
    event.respondWith(fetch(req,{cache:"no-cache"}));
  }
});
