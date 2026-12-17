// Large GLBs and track segments may exceed the HTTP cache's per-file limit.
// Only intercept immutable game assets indexed by their content digest.
const bucket='northline-models-v1';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||request.headers.has('range')||
  !/^\/assets\/.*\.(glb|bin|hdr|webp)$/.test(url.pathname)||!/^[a-f0-9]{16}$/.test(url.searchParams.get('v')||''))return;
 event.respondWith((async()=>{
  let cache;
  try{
   cache=await caches.open(bucket);
   const hit=await cache.match(request);
   if(hit)return hit;
  }catch{/* Browsing policies and private sessions can disable storage. */}
  const fresh=await fetch(request);
  if(cache&&fresh.status===200&&!fresh.redirected&&!fresh.headers.get('content-type')?.includes('text/html')){
   // Respond straight away. A failed write must never prevent a drive.
   const copy=fresh.clone();
   event.waitUntil((async()=>{
    await cache.put(request,copy);
    for(const old of await cache.keys(request,{ignoreSearch:true})){
     if(old.url!==request.url)await cache.delete(old);
    }
   })().catch(()=>{}));
  }
  return fresh;
 })());
});
