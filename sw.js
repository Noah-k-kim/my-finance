const VERSION='8.1.1';
const CACHE='my-finance-shell-v'+VERSION;
const ASSETS=['./index.html','./style.css','./calc.js','./app.js','./landscape.svg','./mark.svg','./manifest.webmanifest','./icon-192.png','./icon-512.png'].map(path=>path+'?v='+VERSION);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('my-finance-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(request.mode==='navigate'){
      try{
        const response=await fetch(request,{cache:'no-store'});
        if(response.ok)return response;
      }catch{}
      return (await cache.match(ASSETS[0]))||Response.error();
    }
    const url=new URL(request.url);
    const key=url.search?request:url.href+'?v='+VERSION;
    return (await cache.match(key))||fetch(request);
  })());
});
