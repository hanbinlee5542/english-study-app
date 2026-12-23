import type {SupabaseClient} from '@supabase/supabase-js'
import {useCallback,useEffect,useMemo,useRef,useState,type RefObject} from 'react'
import {initialProfile,type Profile} from '../domain/model'
import {readProfile,guest,removeProfile,readStamp,saveStamp} from './db'
import {changes,emptyStamp,exchange,mergeProfiles,pendingCounter,type SyncStamp} from './merge'

const integration=import.meta.env.MODE==='integration'
const endpoint=integration?'https://dayling-test.invalid':import.meta.env.VITE_SUPABASE_URL as string|undefined
const publishable=integration?'sb_publishable_local_test':import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string|undefined
export const enabled=integration||!!(endpoint&&/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(endpoint)&&publishable?.startsWith('sb_publishable_'))
const authKey=enabled?'dayling.session.'+new URL(endpoint!).hostname:''
const requested=authKey+'.pending'
export let loginWarning=''
let instance:SupabaseClient|undefined
let transitioning=false
async function client(){
 if(!enabled)throw new Error('이 설치본은 기기 저장 모드예요.')
 if(!instance){
   const {createClient}=await import('@supabase/supabase-js')
   instance=createClient(endpoint!,publishable!,{auth:{storageKey:authKey,flowType:'pkce',detectSessionInUrl:false}})
 }
 return instance
}
export type Account={id:string,email:string,checking?:boolean}
const logoutNotice='dayling.logout-notice'
async function bounded<T>(work:Promise<T>,ms:number){
 let timer:number|undefined
 try{
  return await Promise.race([work,new Promise<undefined>(resolve=>{
   timer=window.setTimeout(()=>resolve(undefined),ms)
  })])
 }finally{clearTimeout(timer)}
}
export const localAccount:Account={id:guest,email:''}
// The initial profile can finish loading before a slow lesson download.
// Track another tab's sign-in/out without reading the credential itself.
export function watchStartupAccount(change:()=>void){
 if(!enabled)return ()=>{}
 const listener=(event:StorageEvent)=>{
  if(event.key===authKey||event.key===null)change()
 }
 window.addEventListener('storage',listener)
 return ()=>window.removeEventListener('storage',listener)
}
export async function currentUser(){
 if(!enabled)return localAccount
 const url=new URL(location.href)
 const code=url.searchParams.get('code')
 const hash=new URLSearchParams(url.hash.slice(1))
 if(code||url.searchParams.has('error_code')||hash.has('error_code')){
  // An authorization link must be redeemed on the browser that started this sign-in.
  history.replaceState(null,'',url.pathname+'#settings/account')
  const started=Number(localStorage.getItem(requested))
  if(code&&started>0&&Date.now()-started<=3600000){
   try{
    const api=await client()
    const {data,error}=await api.auth.exchangeCodeForSession(code)
    if(error||!data.session)throw new Error('login')
    localStorage.removeItem(requested)
    sessionStorage.removeItem('playlist')
    sessionStorage.removeItem('last-playing')
   }catch{loginWarning='로그인 링크를 확인하지 못했어요. 이 브라우저에서 새 메일을 요청해 주세요.'}
  }else loginWarning='링크가 만료됐거나 다른 브라우저에서 열렸어요. 메일을 요청한 브라우저에서 열어 주세요.'
 }
 try{
  if(sessionStorage.getItem(logoutNotice)==='unconfirmed'){
   loginWarning='이 기기에서 로그아웃했어요. 서버의 로그아웃 처리는 확인하지 못했어요.'
   sessionStorage.removeItem(logoutNotice)
  }
 }catch{/* A notice must not prevent guest access. */}
 if(!localStorage.getItem(authKey))return localAccount
 // A refresh may have to wait for the network. Only the SDK can select
 // the account. Keep a separate guest profile usable during that wait.
 const lookup=client().then(api=>api.auth.getSession())
 const result=await bounded(lookup,3000).catch(()=>undefined)
 const session=result?.data.session
 if(session)return {id:session.user.id,email:session.user.email??''}
 if(localStorage.getItem(authKey))return {...localAccount,checking:true}
 if(result?.error)loginWarning='로그인을 확인하지 못했어요. 다시 로그인해 주세요.'
 return localAccount
}
export async function requestCode(email:string){
 const api=await client()
 const emailRedirectTo=location.origin+location.pathname
 const {error}=await api.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo}})
 if(error)throw error
 loginWarning=''
 localStorage.setItem(requested,String(Date.now()))
}
export async function signIn(email:string,token:string){
 const api=await client()
 transitioning=true
 try{
  const {error}=await api.auth.verifyOtp({email,token,type:'email'})
  if(error)throw error
  localStorage.removeItem(requested)
  goToAccount()
 }catch(error){transitioning=false;throw error}
}
function goToAccount(){
 try{
  sessionStorage.removeItem('playlist')
  sessionStorage.removeItem('last-playing')
 }catch{/* The session transition still has to finish. */}
 location.hash='settings/account'
 location.reload()
}
async function logout(id:string,erase=false){
 const api=await client()
 if(erase){
   const {error}=await api.rpc('dayling_delete_account',{expected_owner:id}).abortSignal(AbortSignal.timeout(20000))
   if(error)throw error
 }
 transitioning=true
 try{
  const result=await bounded(api.auth.signOut({scope:'local'}),6000).catch(()=>undefined)
  if(!result||result.error){
   // Local sign-out clears the session before trying server revocation.
   // A network error must not leave the signed-out profile on screen.
   if(localStorage.getItem(authKey)&&!erase)throw result?.error??Error('로그아웃을 확인하지 못했어요.')
   if(!erase)try{sessionStorage.setItem(logoutNotice,'unconfirmed')}catch{/* Optional notice. */}
  }
  if(erase)await removeProfile(id)
  goToAccount()
 }catch(error){
  transitioning=false
  if(!localStorage.getItem(authKey))goToAccount()
  else throw error
 }
}
function useAccountRecovery(checking:boolean,flush:()=>Promise<void>){
 const [status,setStatus]=useState<'checking'|'ready'|'expired'|null>(checking?'checking':null)
 const switching=useRef(false)
 const resume=useCallback(()=>{
  if(transitioning||switching.current)return
  switching.current=true
  void flush().then(()=>goToAccount()).catch(()=>{
   switching.current=false
   setStatus('ready')
  })
 },[flush])
 useEffect(()=>{
  if(!checking)return
  let active=true,pending=false
  let cancel=()=>{}
  const confirmed=()=>{
   if(!active||transitioning)return
   // Never interrupt an exercise, playlist or open editor to switch profiles.
   if(/^#(study|cards|player)(\/|$)/.test(location.hash)||document.querySelector('dialog[open]')){
    setStatus('ready')
   }else resume()
  }
  const retry=async()=>{
   if(!active||pending||!navigator.onLine)return
   pending=true
   try{
    const api=await client()
    if(!active)return
    const result=await bounded(api.auth.getSession(),5000)
    if(result?.data.session)confirmed()
    else if(active&&!localStorage.getItem(authKey))setStatus('expired')
   }catch{/* Keep the guest profile while offline. */}
   finally{pending=false}
  }
  void client().then(api=>{
   if(!active)return
   const {data}=api.auth.onAuthStateChange((event,session)=>{
    if(!active)return
    if(session)confirmed()
    else if(event==='SIGNED_OUT')setStatus('expired')
   })
   cancel=()=>data.subscription.unsubscribe()
  }).catch(()=>{})
  const check=()=>void retry()
  window.addEventListener('online',check)
  window.addEventListener('focus',check)
  const timer=setInterval(check,60000)
  return ()=>{
   active=false
   cancel()
   clearInterval(timer)
   window.removeEventListener('online',check)
   window.removeEventListener('focus',check)
  }
 },[checking,resume])
 return {status,resume}
}
export function useSync(user:Account,latest:RefObject<Profile>,profile:Profile,update:(fn:(p:Profile)=>Profile)=>void,online:boolean,flush:()=>Promise<void>,importRecords:(fn:(p:Profile)=>Profile)=>Promise<void>){
 const account=user.id!==guest
 const recovery=useAccountRecovery(!!user.checking,flush)
 const [stamp,setStamp]=useState<SyncStamp>()
 const stampRef=useRef<SyncStamp|undefined>(undefined)
 const [mergeCandidate,setCandidate]=useState<Profile|null>(null)
 const [mergeError,setMergeError]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState(false)
 const [initialLoad,setInitialLoad]=useState(0)
 const lock=useRef(false)
 const alive=useRef(true)
 const sync=useCallback(async()=>{
   if(!account||lock.current||!stampRef.current||!navigator.onLine)return
   lock.current=true
   setBusy(true)
   try{
     const api=await client()
     const snapshot=latest.current
     const result=await exchange(snapshot,stampRef.current,async(revision,patch)=>{
       const {data,error}=await api.rpc('dayling_exchange',{expected:revision,patch,expected_owner:user.id}).abortSignal(AbortSignal.timeout(20000))
       if(error||!data||typeof data.accepted!=='boolean'||!Number.isSafeInteger(data.revision))throw new Error('동기화를 완료하지 못했어요.')
       return data
     })
     if(!alive.current)return
     const cloud=result.profile
     if(snapshot!==cloud)update(p=>p===snapshot?cloud:mergeProfiles(p,cloud,snapshot))
     await flush()
     if(!alive.current||transitioning)return
     await saveStamp(user.id,result.stamp)
     stampRef.current=result.stamp
     setStamp(result.stamp)
     setError(false)
   }catch{if(alive.current)setError(true)}
   finally{lock.current=false;if(alive.current)setBusy(false)}
 },[account,latest,user.id,update,flush])
 useEffect(()=>{
  alive.current=true
  if(!enabled)return
  if(!account){
   const onSignin=(e:StorageEvent)=>{
     if(e.key===authKey&&e.newValue&&!transitioning&&!user.checking)goToAccount()
   }
   window.addEventListener('storage',onSignin)
   return ()=>window.removeEventListener('storage',onSignin)
  }
  const onStorage=(event:StorageEvent)=>{
   // Supabase normally announces sign-out over BroadcastChannel. The browser
   // storage event still works on devices without that API.
   if(!transitioning&&(event.key===authKey||event.key===null)&&!event.newValue)goToAccount()
  }
  window.addEventListener('storage',onStorage)
  let cancel=()=>{}
  void (async()=>{
   const api=await client()
   if(!alive.current)return
   const {data}=api.auth.onAuthStateChange((event,session)=>{
    if(transitioning)return
    if(event==='SIGNED_OUT'||(event==='SIGNED_IN'||event==='INITIAL_SESSION')&&session?.user.id!==user.id)goToAccount()
   })
   cancel=()=>data.subscription.unsubscribe()
   const saved=await readStamp(user.id)
   if(!saved){
    const candidate=await readProfile(guest)
    if(Object.keys(changes(initialProfile(),candidate)).length>0){
     setCandidate(candidate)
     return
    }
   }
   const previous=saved??emptyStamp()
   stampRef.current=previous
   setStamp(previous)
   void sync()
  })().catch(()=>setError(true))
  return ()=>{
   alive.current=false
   cancel()
   window.removeEventListener('storage',onStorage)
  }
 },[account,sync,user.id,user.checking,initialLoad])
 async function retrySync(){
  if(!stampRef.current&&account&&error&&!mergeCandidate){
   // Reload the baseline and consent choice before any upload.
   setError(false)
   setInitialLoad(n=>n+1)
  }else await sync()
 }
 async function decideMerge(accept:boolean){
   if(!mergeCandidate||lock.current)return
   lock.current=true
   setBusy(true)
   setMergeError(false)
   try{
    if(accept)await importRecords(p=>mergeProfiles(mergeCandidate,p,initialProfile()))
    const previous=emptyStamp()
    await saveStamp(user.id,previous)
    stampRef.current=previous
    setStamp(previous)
    setCandidate(null)
   }catch{setMergeError(true);return}
   finally{lock.current=false;setBusy(false)}
   void sync()
 }
 const countPending=useMemo(()=>stamp&&pendingCounter(stamp.base),[stamp])
 const pending=useMemo(()=>countPending?.(profile)??0,[countPending,profile])
 useEffect(()=>{
  if(!account||!stamp||!online||!pending||error)return
  const t=setTimeout(()=>void sync(),1900)
  return ()=>clearTimeout(t)
 },[account,online,pending,stamp,sync,error])
 useEffect(()=>{
  if(!account||!online)return
  const check=()=>{if(!document.hidden)void sync()}
  window.addEventListener('online',check)
  window.addEventListener('focus',check)
  const interval=setInterval(check,90000)
  check()
  return ()=>{clearInterval(interval);window.removeEventListener('online',check);window.removeEventListener('focus',check)}
 },[account,online,sync])
 return {account,user,recovery,enabled,error,busy,at:stamp?.at||0,pending,sync:retrySync,mergeCandidate,mergeError,decideMerge,
   logout:(erase=false)=>logout(user.id,erase)}
}
