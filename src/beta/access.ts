import {createClient,type Session} from '@supabase/supabase-js'
import {forgetPackages,getBinding,observe,readVersion,saveVersion,validateFiles,versions,type Identity,type LocalVersion} from './archives'
import {grant,offlineAccess} from './lease'
import {permissionShape,sameRelease,type Channel,type Permission,type Release} from './release'
import {betaAuthKey as authKey,type AccessRuntime,type DeviceStatus} from './runtime'
import type {StudyMaterial} from './material'
import {maxTrackBytes} from '../media/pack'
import {dictionaryTerm,type DictionaryReply} from './dictionary'

type View='login'|'checking'|'locked'|'admin'|'open'
type Gate={view:View,message:string,reauth?:boolean}
type Unpacked=Awaited<ReturnType<typeof validateFiles>>
declare global{var daylingMaterial:StudyMaterial|undefined}
const root=document.getElementById('root')!
const deviceKey='dayling.installation'
const denyKey='dayling.disabled'
const pin='dayling.reading'
export const channel:Channel=location.hostname.split('.')[0]==='check'||location.hostname==='localhost'?'check':'beta'
const lockedMessage='인터넷에 연결해 이용 권한을 확인해 주세요.'
const retryMessage='파일을 준비할 수 없어요. 인터넷 연결과 기기 저장 공간을 확인해 주세요.'
const timeout=(secs:number)=>AbortSignal.timeout(1000*secs)
const listeners=new Set<()=>void>()
let gate:Gate={view:'checking',message:'이용 권한을 확인하고 있어요.'}
let status:DeviceStatus|undefined
let owner:Identity|undefined
let active:LocalVersion|undefined
// During an update the on-screen lesson can have a different catalog
// from the server. Never send an old position against the new catalog.
let onlineRelease:Release|null=null
let dictionaryEnabled=false
let exhaustedMonth=''
let opening:Promise<void>|undefined
let wakeAgain=false
let exiting=false
let signedOut=false
let blocked=false
let booted=false
let previous:HTMLDialogElement[]=[]
let untilTimer:number|undefined
let nextObservation=0
let prepared=false
let held=false
export const subscribe=(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn)}}
export const snapshot=()=>gate
function notify(){for(const listener of listeners)listener()}
function update(patch:Partial<DeviceStatus>){
 if(status)status={...status,...patch}
 notify()
}
function show(view:View,message=''){
 if(exiting&&view!=='checking')return
 const mask=view!=='open'
 if(mask){
  if(!root.inert){
   previous=Array.from(root.querySelectorAll<HTMLDialogElement>('dialog[open]'))
   for(const dialog of previous)dialog.close()
   window.speechSynthesis?.cancel()
   window.dispatchEvent(new Event('dayling-pause'))
  }
  root.inert=true
  root.hidden=true
 }else{
  root.hidden=false
  root.inert=false
  for(const dialog of previous)if(dialog.isConnected&&!dialog.open)dialog.showModal()
  previous=[]
  window.dispatchEvent(new Event('dayling-resume'))
 }
 if(view!=='open'&&status?.connected)status={...status,connected:false}
 gate={view,message,reauth:blocked}
 notify()
}

class Refused extends Error {}
function uuidSession(token:string){
 const part=token.split('.')[1]?.replaceAll('-','+').replaceAll('_','/')
 if(!part)return
 return JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'='))).session_id as string|undefined
}
function installed(){
 let id=localStorage.getItem(deviceKey)
 if(!id){
  localStorage.setItem(deviceKey,crypto.randomUUID())
  id=localStorage.getItem(deviceKey)
 }
 if(!id)throw Error('storage')
 return id
}
function localIdentity(){
 const item=localStorage.getItem(authKey)
 if(!item)return
 const data=JSON.parse(item) as Session
 const session=uuidSession(data.access_token)
 if(!session||!data.user?.id||!data.user?.email)return
 return {user:data.user.id,session,device:installed(),email:data.user.email}
}
function matches(who:Identity){
 try{
  const saved=localIdentity()
  return saved?.session===who.session&&saved.user===who.user&&saved.device===who.device&&localStorage.getItem(denyKey)!==who.session
 }catch{return false}
}
function current(who:Identity){
 if(!matches(who)||exiting||signedOut||blocked)throw new Refused()
}
function expired(){
 return !active||!owner||!offlineAccess(active.lease,getBinding(owner,active.release),Date.now(),true,blocked).allowed
}
function canTransfer(){
 return !!owner&&gate.view==='open'&&status?.connected&&matches(owner)&&!expired()&&navigator.onLine
}
const endpoint=String(import.meta.env.VITE_SUPABASE_URL).replace(/\/$/,'')
const projectKey=String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
const guardedFetch:typeof fetch=async(input,init)=>{
 const url=new URL(input instanceof Request?input.url:String(input))
 if(url.origin!==endpoint)throw Error('연결 주소를 확인해 주세요.')
 const invite=url.pathname==='/functions/v1/dayling-invite'
 const rpc=invite||url.pathname.startsWith('/rest/v1/')
 if(rpc){
  const admin=invite||url.pathname==='/rest/v1/rpc/dayling_invites'
  if(admin&&(channel!=='beta'||exiting||signedOut||blocked))throw new Refused()
  if(admin?gate.view!=='admin'||!owner||!matches(owner)||!navigator.onLine:!canTransfer())throw Error('접근 확인 대기 중')
 }
 const response=await fetch(input,{...init,signal:init?.signal??timeout(15)})
 if(rpc&&(response.status===401||response.status===403)){
  show('checking','이용 권한을 다시 확인하고 있어요.')
  void check()
 }
 return response
}
export const client=createClient(endpoint,projectKey,{
 global:{fetch:guardedFetch},auth:{storageKey:authKey,detectSessionInUrl:false,autoRefreshToken:true,persistSession:true}
})

type InviteReply={status?:'accepted'|'failed'|'unknown',error?:string}
let inviting=false

// Registration and delivery form one server-side operation. A connection
// failure after sending is ambiguous. Never replay a POST automatically.
export async function sendInvitation(op:'enroll'|'restore'|'resend',inbox:string,expected_generation:number|null):Promise<InviteReply>{
 if(inviting)return {error:'already'}
 const who=owner
 if(!who||gate.view!=='admin'||channel!=='beta')return {error:'denied'}
 if(!navigator.onLine)return {error:'unavailable'}
 inviting=true
 try{
  const {data}=await client.auth.getSession()
  current(who)
  const session=data.session
  if(!session||session.user.id!==who.user||uuidSession(session.access_token)!==who.session)return {error:'denied'}
  const reply=await guardedFetch(endpoint+'/functions/v1/dayling-invite',{
   method:'POST',cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
   headers:{'Content-Type':'application/json',apikey:projectKey,Authorization:'Bearer '+session.access_token},
   body:JSON.stringify({op,inbox:inbox.trim().toLowerCase(),expected_generation,request_id:crypto.randomUUID()}),
   signal:timeout(27)
  })
  if(reply.status===401||reply.status===403)return {error:'denied'}
  if(!reply.ok)return {status:'unknown'}
  const result=await reply.json()
  current(who)
  if(typeof result?.error==='string')return {error:result.error}
  if(['accepted','failed','unknown'].includes(result?.status))return {status:result.status}
  return {status:'unknown'}
 }catch{return {status:'unknown'}}
 finally{inviting=false}
}

async function authorize(who:Identity,again=true):Promise<{record:Permission,token:string,start:number}>{
 const {data,error}=await client.auth.getSession()
 const token=data.session?.access_token
 if(!token){
  if(!matches(who)||error?.status===401||error?.status===403)throw new Refused()
  throw Error('offline')
 }
 current(who)
 const start=Date.now()
 const res=await fetch('/api/access',{headers:{Authorization:'Bearer '+token},signal:timeout(12),cache:'no-store'})
 if(res.status===401&&again){
  const result=await client.auth.refreshSession()
  if(result.error&&(!result.error.status||result.error.status>=500))throw Error('offline')
  return authorize(who,false)
 }
 if(res.status===401||res.status===403)throw new Refused()
 if(!res.ok)throw Error('offline')
 const record:unknown=await res.json()
 if(!permissionShape(record,channel)||record.user!==who.user||record.session!==who.session)throw new Refused()
 current(who)
 dictionaryEnabled='dictionary' in record&&record.dictionary===true
 return {record,token,start}
}

async function download(who:Identity,release:Release,token:string){
 const response=await fetch('/api/pack/'+release.id,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:timeout(75)})
 if(response.status===401||response.status===403)throw new Refused()
 if(!response.ok)throw Error('incomplete')
 const bytes=await response.arrayBuffer()
 current(who)
 if(!booted)show('checking','받은 학습 자료를 확인하고 있어요.')
 const data=await validateFiles(bytes,release)
 current(who)
 return {data,bytes}
}

// Use the same channel, release and session as the protected exercise pack.
// Only a numeric position crosses the network. A changed account, revoked
// invitation or release switch must not finish a previously requested clip.
async function audio(who:Identity,release:Release,index:number,signal:AbortSignal){
 const usable=()=>!signal.aborted&&canTransfer()&&!!active&&sameRelease(release,active.release)&&
  !!onlineRelease&&sameRelease(release,onlineRelease)
 if(!Number.isSafeInteger(index)||index<0||index>=1000000||!usable())return
 const {data}=await client.auth.getSession()
 const token=data.session?.access_token
 current(who)
 if(!token||!usable())return
 const response=await fetch('/api/audio/'+release.id+'/'+index,{
  headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal
 })
 current(who)
 if(!usable())return
 if(response.status===401||response.status===403){
  show('checking','이용 권한을 확인하고 있어요.')
  void check()
  return
 }
 if(!response.ok||response.headers.get('Content-Type')?.split(';')[0]!=='audio/mpeg'||
   Number(response.headers.get('Content-Length'))>maxTrackBytes)return
 const clip=await response.blob()
 current(who)
 if(usable()&&clip.size>0&&clip.size<=maxTrackBytes)return clip
}

async function lookup(who:Identity,release:Release,text:string,signal:AbortSignal):Promise<DictionaryReply>{
 const usable=()=>!signal.aborted&&canTransfer()&&!!active&&sameRelease(release,active.release)&&
  !!onlineRelease&&sameRelease(release,onlineRelease)
 if(!dictionaryTerm(text))return {kind:'restricted'}
 if(!usable())return {kind:'offline'}
 if(!dictionaryEnabled)return {kind:'unavailable'}
 const month=new Date().toISOString().slice(0,7)
 if(exhaustedMonth===month)return {kind:'quota'}
 const {data}=await client.auth.getSession()
 const token=data.session?.access_token
 current(who)
 if(!token||!usable())return {kind:'error'}
 const response=await fetch('/api/dictionary',{
  method:'POST',cache:'no-store',redirect:'error',signal,
  headers:{Authorization:'Bearer '+token,'X-Dayling-Release':release.id,'Content-Type':'application/json'},
  body:JSON.stringify({text})
 })
 current(who)
 if(!usable())return {kind:'error'}
 if(response.status===401||response.status===403){
  void check()
  return {kind:'error'}
 }
 const reply=await response.json() as DictionaryReply
 if(!usable())return {kind:'error'}
 if(response.status===429){
  if(reply?.kind!=='quota')return {kind:'limited'}
  exhaustedMonth=month
  return {kind:'quota'}
 }
 if(!response.ok)return {kind:reply?.kind==='unavailable'?'unavailable':'error'}
 if(reply?.kind==='missing')return reply
 if(reply?.kind==='found'&&Array.isArray(reply.meanings)&&reply.meanings.length&&reply.meanings.every(m=>typeof m==='string'))return reply
 return {kind:'error'}
}

async function cacheInfo(){
 if(!('serviceWorker' in navigator)||!window.isSecureContext)return false
 try{
  const worker=navigator.serviceWorker.controller
  if(!worker)return false
  return await new Promise<boolean>(resolve=>{
   const pair=new MessageChannel()
   const timer=setTimeout(()=>{pair.port1.close();resolve(false)},3000)
   pair.port1.onmessage=e=>{clearTimeout(timer);pair.port1.close();resolve(e.data?.ready===true)}
   worker.postMessage('inspect',[pair.port2])
  })
 }catch{return false}
}
async function shellReady(){
 prepared=await cacheInfo()
 if(status)update({ready:prepared})
}
function prepareShell(){
 if(!('serviceWorker' in navigator)||!window.isSecureContext)return
 navigator.serviceWorker.addEventListener('controllerchange',()=>void shellReady())
 void navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(async reg=>{
  await navigator.serviceWorker.ready
  await shellReady()
  const changed=()=>{if(reg.waiting)update({update:true})}
  reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',changed))
  changed()
 }).catch(()=>update({ready:false}))
}
async function anotherWindow(){
 if(!navigator.locks?.query)return false
 const {held}=await navigator.locks.query()
 return held?.some(lock=>lock.name===pin)??false
}
async function pinVersion(){
 if(held||!navigator.locks)return
 await new Promise<void>((resolve,reject)=>{
  void navigator.locks.request(pin,{mode:'shared'},async()=>{
   held=true
   resolve()
   await new Promise<void>(done=>window.addEventListener('pagehide',()=>{held=false;done()},{once:true}))
  }).catch(reject)
 })
}
function monitor(){
 if(untilTimer!==undefined)window.clearTimeout(untilTimer)
 if(!active||!owner)return
 const result=offlineAccess(active.lease,getBinding(owner,active.release),Date.now(),true,blocked)
 if(!result.allowed){show('locked',lockedMessage);return}
 active={...active,lease:result.lease}
 untilTimer=window.setTimeout(()=>{
  if(expired()){
   show('locked',lockedMessage)
   if(navigator.onLine)void check()
  }else monitor()
 },result.remaining)
}

async function start(who:Identity,entry:LocalVersion,connected:boolean,admin:boolean,files?:Unpacked,issue?:string,updateReady=false){
 const result=offlineAccess(entry.lease,getBinding(who,entry.release),Date.now(),true,blocked)
 if(!result.allowed){show('locked',lockedMessage);return}
 current(who)
 await pinVersion()
 const data=booted?undefined:files??await readVersion(entry)
 current(who)
 active={...entry,lease:result.lease}
 await observe(active,Date.now())
 current(who)
 const wasOnline=status?.connected
 if(data)show('checking','학습 화면을 열고 있어요.')
 status={connected,ready:prepared,admin,channel,version:entry.release,bytes:entry.bytes,until:result.until,issue,update:updateReady,
  dictionary:connected&&dictionaryEnabled&&!!onlineRelease&&sameRelease(entry.release,onlineRelease)}
 if(data){
  const email=localIdentity()?.email
  if(!email)throw new Refused()
  const runtime:AccessRuntime={account:{id:who.user,email},client,subscribe,check,logout,
   audio:(index,signal)=>audio(who,entry.release,index,signal),
   lookup:(text,signal)=>lookup(who,entry.release,text,signal),
   canListen:()=>gate.view==='open'&&!exiting&&!signedOut&&matches(who)&&!!active&&sameRelease(entry.release,active.release)&&!expired(),
   status:()=>status!,administrator:()=>{if(status?.admin&&canTransfer()){history.replaceState(null,'','/#manage');location.reload()}}}
  globalThis.daylingAccess=runtime
  globalThis.daylingMaterial=data.material
  const style=document.createElement('style')
  style.textContent=data.css
  document.head.appendChild(style)
  const url=URL.createObjectURL(new Blob([data.script.slice().buffer],{type:'text/javascript'}))
  try{
   await import(/* @vite-ignore */url)
   booted=true
  }finally{URL.revokeObjectURL(url)}
 }
 current(who)
 if(expired()){show('locked',lockedMessage);return}
 show('open')
 monitor()
 if(connected&&!wasOnline)window.dispatchEvent(new Event('dayling-connected'))
}

async function resolveAccess(){
 if(exiting||blocked||gate.view==='login'&&signedOut)return
 const identity=localIdentity()
 if(!identity){if(owner)throw new Refused();show('login');return}
 const {user,session,device}=identity
 const who={user,session,device}
 if(owner&&(owner.session!==session||owner.user!==user||owner.device!==device))throw new Refused()
 owner=who
 current(who)
 const {running,next}=await versions(who)
 let verified:Awaited<ReturnType<typeof authorize>>|undefined
 if(navigator.onLine){
  try{verified=await authorize(who)}
  catch(error){if(error instanceof Refused)throw error}
 }
 current(who)
 if(!verified){
  if(gate.view==='admin'||location.hash==='#manage'){
   show('locked','초대 관리는 인터넷에 연결한 뒤 이용할 수 있어요.')
   return
  }
  // A network failure never creates a fresh grant or renews a timestamp.
  const previous=active??running
  if(!previous){show('locked',lockedMessage);return}
  await start(who,previous,false,false)
  return
 }
 const {record,token,start:started}=verified
 const {release,admin}=record
 onlineRelease=release
 if(!release||location.hash==='#manage'&&admin){
  if(untilTimer!==undefined)window.clearTimeout(untilTimer)
  if(!release){
   active=undefined
   await forgetPackages(who)
  }
  if(admin)show('admin')
  else show('locked','시험 자료가 준비되면 다시 확인해 주세요.')
  return
 }
 if(location.hash==='#manage')history.replaceState(null,'','/#home')
 const lease=grant(getBinding(who,release),record.now,started,Date.now())
 const previous=active??running
 const changed=!!previous&&!sameRelease(previous.release,release)
 const stage=changed&&(booted||await anotherWindow())
 const cached=[running,next].find(v=>v&&sameRelease(v.release,release))
 let data:Unpacked|undefined
 let fresh:ArrayBuffer|undefined
 let installed:LocalVersion
 try{
  if(cached&&(!booted||changed)){
   try{data=await readVersion(cached)}catch{/* Repair only with a fresh, fully verified copy. */}
  }
  if(!data&&(!cached||!booted||changed)){
   if(!booted)show('checking','학습 자료를 내려받고 있어요.')
   const fetched=await download(who,release,token)
   data=fetched.data
   fresh=fetched.bytes
  }
  current(who)
  if(fresh&&!booted)show('checking','학습 자료를 기기에 저장하고 있어요.')
  installed=await saveVersion({release,lease,bytes:fresh?.byteLength??cached!.bytes},stage,fresh)
 }catch(error){
  if(error instanceof Refused)throw error
  if(previous&&changed){
   await start(who,previous,true,admin,undefined,'새 파일을 준비하지 못해 이전 버전을 유지했어요. 연결과 저장 공간을 확인해 주세요.')
   return
  }
  throw error
 }
 if(stage&&previous)await start(who,previous,true,admin,undefined,undefined,true)
 else await start(who,installed,true,admin,data)
}

async function refuse(){
 if(exiting||blocked)return
 blocked=true
 const old=owner
 if(old){
  try{localStorage.setItem(denyKey,old.session)}catch{/* Storage failure still closes this view. */}
 }
 show('locked','로그인이 만료됐거나 이용 권한이 없어요. 다시 로그인하거나 운영자에게 문의해 주세요.')
 await Promise.allSettled([old&&forgetPackages(old),globalThis.daylingAccess?.flush?.()])
}
export function check():Promise<void>{
 if(opening){wakeAgain=true;return opening}
 const work=async()=>{
  do{
   wakeAgain=false
   try{
    if(navigator.locks)await navigator.locks.request('dayling-start',resolveAccess)
    else await resolveAccess()
   }catch(error){
    if(error instanceof Refused)await refuse()
    else show('locked',retryMessage)
   }
  }while(wakeAgain&&!exiting&&!blocked)
 }
 opening=work().finally(()=>{opening=undefined})
 return opening
}
export async function logout(){
 if(exiting)return
 const prior=owner
 await globalThis.daylingAccess?.flush?.()
 exiting=true
 show('checking','이 기기에서 로그아웃하고 있어요.')
 try{
  if(prior)localStorage.setItem(denyKey,prior.session)
  const saved=localIdentity()
  if(!prior||!saved||saved.session===prior.session){
   if(navigator.onLine)await Promise.race([client.auth.signOut({scope:'local'}),new Promise(done=>setTimeout(done,4200))]).catch(()=>{})
   if(!prior||!localIdentity()||localIdentity()?.session===prior.session)localStorage.removeItem(authKey)
  }
  await forgetPackages(prior)
 }catch{
  try{if(!prior||prior.session===localIdentity()?.session)localStorage.removeItem(authKey)}catch{/* Show the storage warning after reload. */}
 }
 history.replaceState(null,'','/')
 location.reload()
}

let authenticating=false
export async function login(email:string,challenge?:string,token?:string){
 const response=await fetch('/api/code',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:challenge?'verify':'request',email,challenge,token}),signal:timeout(25)})
 if(!response.ok){
  if(response.status===429)throw Error('인증 요청 한도에 도달했어요. 잠시 후 새 코드를 요청해 주세요.')
  if(response.status===400&&challenge)throw Error('번호가 맞지 않거나 만료됐어요. 최근에 받은 코드를 확인해 주세요.')
  throw Error('메일 인증을 준비할 수 없어요. 잠시 후 다시 시도하거나 운영자에게 알려 주세요.')
 }
 const body=await response.json()
 if(!challenge&&response.status===202&&typeof body.challenge==='string')return body.challenge as string
 if(!body.session?.access_token||!body.session.refresh_token)throw Error('다시 인증해 주세요.')
 authenticating=true
 try{
  const result=await client.auth.setSession(body.session)
  if(result.error||!result.data.session||result.data.user?.email?.toLowerCase()!==email.toLowerCase())throw Error('로그인을 확인할 수 없어요.')
  await forgetPackages()
  localStorage.removeItem(denyKey)
  blocked=false
  signedOut=false
  show('checking','이용 권한을 확인하고 있어요.')
  await check()
 }finally{authenticating=false}
}

function inspectClock(){
 if(!active||!owner||gate.view!=='open')return
 const currentTime=Date.now()
 if(expired()){
  show('locked',lockedMessage)
  if(navigator.onLine)void check()
  return
 }
 active.lease.seen=currentTime
 if(currentTime>=nextObservation){
  nextObservation=currentTime+20000
  void observe(active,currentTime).catch(()=>update({ready:false,issue:retryMessage}))
 }
}
function recheck(){
 if(exiting||blocked||authenticating||document.hidden||!owner||gate.view==='login')return
 if(navigator.onLine)show('checking','이용 권한을 확인하고 있어요.')
 void check()
}
export function launch(){
 prepareShell()
 const identityChanged=()=>{
  if(!owner||exiting||authenticating||blocked)return
  if(!matches(owner)){
   signedOut=true
   void refuse()
  }
 }
 window.addEventListener('storage',e=>{
  if(!e.key||[authKey,deviceKey,denyKey].includes(e.key))identityChanged()
 })
 client.auth.onAuthStateChange((event,data)=>{
  if(exiting||authenticating||!owner)return
  if(event==='SIGNED_OUT'||data&&data.user.id!==owner.user)void refuse()
 })
 // Check before the application receives an input or reconnect event.
 for(const name of ['pointerdown','keydown','beforeinput','click','submit']){
  window.addEventListener(name,e=>{
   if(gate.view!=='open')return
   inspectClock()
   if(snapshot().view!=='open'){e.preventDefault();e.stopImmediatePropagation()}
  },true)
 }
 window.addEventListener('pagehide',()=>{if(active)void observe(active,Date.now()).catch(()=>{})})
 window.addEventListener('pageshow',e=>{if(e.persisted)recheck()})
 window.addEventListener('online',recheck,true)
 window.addEventListener('offline',()=>{
  update({connected:false})
  if(gate.view==='admin')show('locked','초대 관리는 인터넷에 연결한 뒤 이용할 수 있어요.')
  else inspectClock()
 },true)
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
   if(active)void observe(active,Date.now()).catch(()=>{})
   if(gate.view==='open'||gate.view==='admin')show('checking','이용 권한을 확인하고 있어요.')
  }else recheck()
 },true)
 window.setInterval(inspectClock,2000)
 window.setInterval(()=>{
  if(!document.hidden&&navigator.onLine&&owner&&!blocked&&gate.view!=='login'&&!opening)void check()
 },60000)
 void check()
}
