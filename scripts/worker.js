const scope = self.registration.scope
const PREFIX = 'dayling:' + scope + ':'
const index = new URL('./index.html',scope).href
const selection = new URL('./.dayling-release',scope).href
const manifest = {version:VERSION,files:FILES,bytes:BYTES}
function bundle({version,files,bytes}){
 const urls=new Map(Object.entries(files).map(([file,hash])=>[new URL(file,scope).href,hash]))
 return {version,urls,bytes,name:PREFIX+version}
}
const built=bundle(manifest)
const request=(pack,url)=>new Request(url,{cache:'reload',integrity:pack.urls.get(url),credentials:'same-origin'})
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(built.name).then(cache=>cache.addAll([...built.urls.keys()].map(url=>request(built,url)))))
})

async function inspect(pack,repair=false){
 const cache=await caches.open(pack.name)
 const present=new Set((await cache.keys()).map(request=>request.url))
 const missing=[...pack.urls.keys()].filter(url=>!present.has(url))
 if(repair&&missing.length){
  await cache.addAll(missing.map(url=>request(pack,url)))
  return inspect(pack)
 }
 return {version:pack.version,bytes:pack.bytes,missing:missing.length,total:pack.urls.size}
}

// Chrome can still be running the previous worker on a quick relaunch. Ask
// the installed worker which complete set of files it owns. The browser
// remains in charge of activating workers and closing old caches.
function offer(){
 const worker=self.registration.waiting
 if(!worker||worker.state!=='installed')return Promise.resolve(null)
 return new Promise(resolve=>{
  const {port1,port2}=new MessageChannel()
  const timer=setTimeout(()=>finish(null),1200)
  function finish(value){
   clearTimeout(timer)
   port1.close()
   resolve(value)
  }
  port1.onmessage=({data})=>finish(worker===self.registration.waiting&&data?.files?.['./index.html']?data:null)
  try{worker.postMessage('dayling.offer',[port2])}
  catch{port2.close();finish(null)}
 })
}
async function selected(){
 const entry=await caches.match(selection,{cacheName:built.name})
 if(!entry)return built
 return bundle(await entry.json())
}
// Keep the choice across worker restarts, including requests for lazy pages
// whose hashed filenames and content packs differ from the previous build.
let active
const serving=()=>active??=selected().catch(()=>built)
async function launch(event,pack){
 if(!self.registration.waiting||!(event.request.url===scope||event.request.url===index))return pack
 const next=await offer()
 if(!next||next.version===pack.version)return pack
 const candidate=bundle(next)
 if((await inspect(candidate)).missing)return pack
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
 if(windows.some(client=>client.url.startsWith(scope)&&client.id!==event.resultingClientId))return pack
 const cache=await caches.open(built.name)
 await cache.put(selection,new Response(JSON.stringify(next)))
 active=Promise.resolve(candidate)
 return candidate
}

async function status(repair){
 const pack=await serving()
 const result=await inspect(pack,repair)
 const next=await offer()
 return {...result,update:!!next&&next.version!==pack.version}
}
self.addEventListener('message',event=>{
 if(event.data?.type==='dayling.join'){
  if(event.source?.type==='window'&&event.source.url.startsWith(scope)){
   event.waitUntil(serving().then(pack=>{if(pack.urls.has(event.data.entry))return self.clients.claim()}))
  }
  return
 }
 const port=event.ports[0]
 if(!port)return
 if(event.data==='dayling.offer'){port.postMessage(manifest);return}
 if(!['dayling.status','dayling.repair'].includes(event.data))return
 event.waitUntil(status(event.data==='dayling.repair').then(value=>port.postMessage(value)).catch(()=>port.postMessage(null)))
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const name of await caches.keys()){
   if(name.startsWith(PREFIX)&&name!==built.name)await caches.delete(name)
  }
  await self.clients.claim()
 })())
})
async function serve(event){
 const req=event.request
 let pack=await serving()
 if(req.mode==='navigate')pack=await launch(event,pack).catch(()=>pack)
 const key=req.mode==='navigate'&&!pack.urls.has(req.url)?index:req.url
 if(!pack.urls.has(key))return fetch(req)
 const cache=await caches.open(pack.name)
 const saved=await cache.match(key)
 if(saved)return saved
 const response=await fetch(request(pack,key))
 if(response.ok){
  try{await cache.put(key,response.clone())}catch{/* Keep the network response if storage is full. */}
 }
 return response
}
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method==='GET'&&req.url.startsWith(scope))event.respondWith(serve(event))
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
