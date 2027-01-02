const CACHE='aether-forge-3-1';
const APP=['./','./index.html','./styles.css','./main.js','./model.js','./renderer.js','./terrain.js','./editor.js','./utils.js','./universe.js','./geography.js','./studio.js','./fallback.js','./manifest.webmanifest','./app-icon.svg','./app-icon-192.png','./app-icon-512.png'];
const CDN=['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js','https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(APP);await Promise.allSettled(CDN.map(u=>cache.add(u)));await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('aether-forge-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  const req=event.request;if(req.method!=='GET')return;const u=new URL(req.url),isLocal=u.origin===self.location.origin&&u.pathname.startsWith(new URL(self.registration.scope).pathname),isCDN=CDN.includes(req.url)||['fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname);if(!isLocal&&!isCDN)return;
  event.respondWith((async()=>{const cache=await caches.open(CACHE);if(isLocal){try{const response=await fetch(req);if(response.ok)await cache.put(req,response.clone());return response;}catch{const cached=await cache.match(req);if(cached)return cached;if(req.mode==='navigate')return (await cache.match('./index.html'))||Response.error();return Response.error();}}
    const cached=await cache.match(req);if(cached)return cached;try{const response=await fetch(req);if(response.ok||response.type==='opaque')await cache.put(req,response.clone());return response;}catch{return Response.error();}})());
});
