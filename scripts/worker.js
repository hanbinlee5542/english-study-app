const PREFIX = 'dayling:' + self.registration.scope + ':'
const CACHE = PREFIX + VERSION
const localFiles = new Map(Object.entries(FILES).map(([file,hash])=>[new URL(file, self.registration.scope).href,hash]))
const assetRequest=url=>new Request(url,{cache:'reload',integrity:localFiles.get(url),credentials:'same-origin'})
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...localFiles.keys()].map(assetRequest))))
})
async function inspect(repair){
 const cache=await caches.open(CACHE)
 const present=new Set((await cache.keys()).map(request=>request.url))
 const missing=[...localFiles.keys()].filter(url=>!present.has(url))
 if(repair&&missing.length){
   await cache.addAll(missing.map(assetRequest))
   return inspect(false)
 }
 return {version:VERSION,bytes:BYTES,missing:missing.length,total:localFiles.size}
}
self.addEventListener('message',event=>{
 if(event.data?.type==='dayling.join'){
   if(event.source?.type==='window'&&event.source.url.startsWith(self.registration.scope)&&localFiles.has(event.data.entry)){
     event.waitUntil(self.clients.claim())
   }
   return
 }
 const port=event.ports[0]
 if(!port||!['dayling.status','dayling.repair'].includes(event.data))return
 event.waitUntil(inspect(event.data==='dayling.repair').then(value=>port.postMessage(value)).catch(()=>port.postMessage(null)))
})
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const req=event.request
  if(req.method!=='GET' || !req.url.startsWith(self.registration.scope)) return
  const key=req.mode==='navigate'&&!localFiles.has(req.url)?new URL('./index.html',self.registration.scope).href:req.url
  if(!localFiles.has(key)) return
  event.respondWith(caches.open(CACHE).then(async cache=>{
    const saved=await cache.match(key)
    if(saved)return saved
    const response=await fetch(assetRequest(key))
    if(response.ok){
      try{await cache.put(key,response.clone())}catch{/* Serve the network response if storage is full. */}
    }
    return response
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const open=windows.find(client=>client.url.startsWith(self.registration.scope)&&'focus' in client)
    if(open){
      try{await open.focus();return}catch{/* The tab may have closed. */}
    }
    await self.clients.openWindow(self.registration.scope)
  })())
})
