// Only the public offline fallback is cached. Never cache API responses, tiles,
// workspace HTML or personal data. Online navigation always uses the network.
const CACHE='autogo-public-offline-v2';
const PUBLIC=['/offline.html','/offline.css','/icons/icon-192.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PUBLIC))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('autogo-public-offline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(PUBLIC.includes(url.pathname))event.respondWith(fetch(req).catch(()=>caches.open(CACHE).then(c=>c.match(req))));
 else if(req.mode==='navigate')event.respondWith(fetch(req).catch(()=>caches.open(CACHE).then(c=>c.match('/offline.html'))));
});
