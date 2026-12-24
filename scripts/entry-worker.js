// Cache only the public login surface. Each installation has a separate
// manifest and waits for older pages to close before it takes control.
const inventory=__INVENTORY__
const cacheName='dayling-entry-'+__REVISION__
const urls=Object.keys(inventory)
async function valid(res,path){
 if(!res||!res.ok||res.redirected)return false
 const digest=await crypto.subtle.digest('SHA-256',await res.arrayBuffer())
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')===inventory[path]
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const store=await caches.open(cacheName)
 await Promise.all(urls.map(async path=>{
  const res=await fetch(path,{cache:'no-store',redirect:'error'})
  if(!await valid(res.clone(),path))throw Error('설치 파일 확인 실패')
  await store.put(path,res)
 }))
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('dayling-entry-')&&key!==cacheName)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 const url=new URL(req.url)
 const path=url.pathname==='/index.html'?'/':url.pathname
 if(req.method!=='GET'||url.origin!==self.location.origin||url.search||!Object.hasOwn(inventory,path))return
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName)
  const stored=await cache.match(path)
  if(stored)return stored
  const res=await fetch(path,{cache:'no-store',redirect:'error'})
  if(!await valid(res.clone(),path))throw Error('다른 판본의 파일')
  await cache.put(path,res.clone())
  return res
 })())
})
self.addEventListener('message',event=>{
 if(event.data!=='inspect'||!event.ports[0])return
 event.waitUntil((async()=>{
  try{
   const store=await caches.open(cacheName)
   const results=await Promise.all(urls.map(async path=>valid(await store.match(path),path)))
   event.ports[0].postMessage({ready:results.every(Boolean)})
  }catch{event.ports[0].postMessage({ready:false})}
 })())
})
