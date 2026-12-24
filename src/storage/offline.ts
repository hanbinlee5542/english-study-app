import {useEffect,useState,useSyncExternalStore} from 'react'

const display=window.matchMedia('(display-mode: standalone)')
function subscribeDisplay(change:()=>void){
 display.addEventListener('change',change)
 return ()=>display.removeEventListener('change',change)
}
function standalone(){
 return display.matches||(navigator as Navigator&{standalone?:boolean}).standalone===true
}
export function useStandalone(){
 return useSyncExternalStore(subscribeDisplay,standalone)
}

type Status='development'|'unsupported'|'preparing'|'connecting'|'ready'|'incomplete'|'failed'
type Report={status:Status,missing?:number,bytes?:number,update?:boolean}
const available=import.meta.env.PROD&&'serviceWorker' in navigator&&window.isSecureContext
let report:Report={status:!import.meta.env.PROD?'development':available?'preparing':'unsupported'}
const listeners=new Set<()=>void>()
const subscribe=(callback:()=>void)=>{
 listeners.add(callback)
 return ()=>{listeners.delete(callback)}
}
function publish(value:Report){
 report=value
 for(const listener of listeners)listener()
}
const observed=new WeakSet<ServiceWorkerRegistration>()
const workers=new WeakSet<ServiceWorker>()
const joining=new WeakSet<ServiceWorker>()
const serving=(worker:ServiceWorker|null)=>worker?.state==='activated'||worker?.state==='activating'
let registration:ServiceWorkerRegistration|undefined
let request=0
function inspect(worker:ServiceWorker,repair:boolean){
 return new Promise<Report>((resolve,reject)=>{
   const {port1,port2}=new MessageChannel()
   const timer=setTimeout(()=>{port1.close();reject(Error('timeout'))},repair?45000:7000)
   port1.onmessage=({data})=>{
    clearTimeout(timer)
    port1.close()
    if(!data||!Number.isSafeInteger(data.total)||data.total<1||!Number.isSafeInteger(data.bytes)||data.bytes<1||
       !Number.isSafeInteger(data.missing)||data.missing<0||data.missing>data.total){reject(Error('missing'));return}
    resolve({status:data.missing?'incomplete':'ready',missing:data.missing,bytes:data.bytes,update:!!data.update})
   }
   try{worker.postMessage(repair?'dayling.repair':'dayling.status',[port2])}
   catch(error){clearTimeout(timer);port1.close();port2.close();reject(error)}
 })
}
function observe(reg:ServiceWorkerRegistration){
 const watch=()=>{
  const worker=reg.installing??reg.waiting??reg.active
  if(!worker||workers.has(worker))return
  workers.add(worker)
  worker.addEventListener('statechange',()=>{
    if(worker.state==='activated'||worker.state==='installed'&&reg.active)void refreshOffline()
    if(worker.state==='redundant'&&!reg.active)publish({status:'failed'})
  })
 }
 if(!observed.has(reg)){
  reg.addEventListener('updatefound',watch)
  observed.add(reg)
 }
 watch()
}
export async function refreshOffline(repair=false){
 if(!available)return
 const id=++request
 if(repair)publish({status:'preparing'})
 try{
   if(!registration||!registration.active&&!registration.installing){
     registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
   }
   if(id!==request)return
   observe(registration)
   const active=registration.active
   if(!active||!serving(active)){
     publish({status:registration.installing||registration.waiting||active?'preparing':'failed'})
     return
   }
   // A navigation can race the claim in the first activation. Ask once,
   // and only let the worker for this build handle the new document.
   if(!navigator.serviceWorker.controller&&!joining.has(active)){
     joining.add(active)
     active.postMessage({type:'dayling.join',entry:import.meta.url})
   }
   const next=await inspect(active,repair)
   if(id!==request)return
   // A successful current-controller handshake can arrive before the
   // document observes "activated", particularly after a WebKit navigation.
   const controlsTab=active===navigator.serviceWorker.controller&&serving(active)
   const status=next.status==='ready'&&!controlsTab?'connecting':next.status
   publish({...next,status})
 }catch{
   if(id===request)publish({status:'failed'})
 }
}
export function prepareOffline(){
 if(!available)return
 const manager=navigator.serviceWorker
 const check=()=>void refreshOffline()
 manager.addEventListener('controllerchange',check)
 // If this document replaced the one that started installation, the
 // registration may change state before our register() call resolves.
 // Observe that transition separately, including the very first visit.
 void manager.ready.then(reg=>{
   if(reg.scope!==new URL('./',location.href).href)return
   observe(reg)
   if(!manager.controller||reg===registration&&report.status==='preparing')check()
 })
 if(document.readyState==='complete')check()
 else window.addEventListener('load',check,{once:true})
}
export function useOffline(){
 const data=useSyncExternalStore(subscribe,()=>report)
 useEffect(()=>{
   const check=()=>void refreshOffline()
   check()
   window.addEventListener('focus',check)
   window.addEventListener('online',check)
   return ()=>{
    window.removeEventListener('focus',check)
    window.removeEventListener('online',check)
   }
 },[])
 return data
}

// A route import can fail while the first installation takes control.
// Check the worker serving this tab, not an update or an earlier report.
export async function canReloadLocally(){
 const controller=available?navigator.serviceWorker.controller:null
 if(!controller||!serving(controller))return false
 try{
  const result=await inspect(controller,false)
  return result.status==='ready'&&navigator.serviceWorker.controller===controller&&serving(controller)
 }catch{return false}
}

type RecoveryStatus='checking'|'ready'|'unavailable'
export function useRecoveryStatus(enabled:boolean){
 const [status,setStatus]=useState<RecoveryStatus>('checking')
 useEffect(()=>{
  if(!enabled||!available)return
  let generation=0
  const manager=navigator.serviceWorker
  let current:ServiceWorker|null=null
  const check=()=>{
   if(current!==manager.controller){
    current?.removeEventListener('statechange',check)
    current=manager.controller
    current?.addEventListener('statechange',check)
   }
   const id=++generation
   setStatus('checking')
   void canReloadLocally().then(ready=>{
    if(generation===id)setStatus(ready?'ready':'unavailable')
   })
  }
  check()
  manager.addEventListener('controllerchange',check)
  window.addEventListener('focus',check)
  return ()=>{
   generation++
   current?.removeEventListener('statechange',check)
   manager.removeEventListener('controllerchange',check)
   window.removeEventListener('focus',check)
  }
 },[enabled])
 return [available?status:'unavailable',()=>setStatus('unavailable')] as const
}
