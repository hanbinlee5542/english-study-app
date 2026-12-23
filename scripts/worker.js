const PREFIX = 'dayling:' + self.registration.scope + ':'
const CACHE = PREFIX + VERSION
const localFiles = new Set(FILES.map(file => new URL(file, self.registration.scope).href))
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)))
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
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(key)) || fetch(req)))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil(self.clients.openWindow(self.registration.scope))
})
