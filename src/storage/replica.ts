import {useCallback,useEffect,useRef,useState} from 'react'
import {initialProfile,type Profile} from '../domain/model'
import {writeLocal,emptyHead,headKey,replaceLocal,readParts,writeParts,type LocalHead,type LocalSnapshot} from './db'
import {mergeProfiles,same} from './merge'
import {discardPending,recoverPending,retainPending} from './pending'

// An IDB readwrite transaction serializes the compare, merge and write in all tabs.
// Every explicit reset changes the generation so an old tab cannot restore erased data.
export async function commitLocal(user:string,base:LocalSnapshot,local:Profile,transform?:Update){
 return writeLocal(async tx=>{
 const profiles=tx.objectStore('profiles'),sync=tx.objectStore('sync')
 const head:LocalHead=await sync.get(headKey(user))??emptyHead
 if(head.erased)return {snapshot:{...head,profile:initialProfile()},replaced:true,write:false}
 const replaced=base.generation!==head.generation
 const changed=replaced||base.revision!==head.revision
 let disk=base.profile
 if(changed)disk=await readParts(profiles,user)
 const merged=replaced||local===base.profile?disk:!changed?local:mergeProfiles(local,disk,base.profile)
 // Apply conditional batch edits to the newest revision under the same write lock.
 const profile=transform&&!replaced?transform(merged):merged
 const write=profile!==disk&&(!changed||!same(profile,disk))
 const revision=head.revision+Number(write)
 if(write){
   const next={revision,generation:head.generation,partitioned:true}
   await writeParts(profiles,user,profile,head.partitioned?disk:undefined)
   await sync.put(next,headKey(user))
 }
 const snapshot:LocalSnapshot={...head,...(write?{partitioned:true}:{}),revision,profile}
 return {snapshot,replaced,write}
 })
}

type Update=(p:Profile)=>Profile
export function useLocalProfile(user:string,initial:LocalSnapshot,temporary:boolean,onReplace:(external:boolean)=>void){
 const [profile,setProfile]=useState(()=>temporary?initial.profile:recoverPending(user,initial))
 const latest=useRef(profile)
 const pending=useRef(profile!==initial.profile)
 const saved=useRef(initial)
 const chain=useRef(Promise.resolve())
 const [saveError,setSaveError]=useState(false)
 const channel=useRef<BroadcastChannel|null>(null)
 const apply=useCallback((p:Profile)=>{
  latest.current=p
  setProfile(p)
 },[])
 const broadcast=useCallback(()=>{
  try{channel.current?.postMessage(saved.current.revision)}catch{/* Re-read on window focus. */}
 },[])
 const persist=useCallback((read=false,replacement?:Profile,transform?:Update)=>{
  const action=async()=>{
   if(temporary){
    if(replacement){onReplace(false);apply(replacement)}
    if(transform)apply(transform(latest.current))
    return
   }
   const previous=saved.current
   if(replacement){
    saved.current=await replaceLocal(user,replacement)
    onReplace(false)
    apply(saved.current.profile)
    broadcast()
   }else{
    const snapshot=latest.current
    if(!read&&!transform&&snapshot===previous.profile)return
    const result=await commitLocal(user,previous,snapshot,transform)
    saved.current=result.snapshot
    const combined=result.snapshot.profile
    if(result.replaced){
     apply(combined)
     onReplace(true)
     if(transform)throw new Error("기기 기록이 변경됐어요.")
    }else if(combined!==snapshot){
     // Retain any input made while the IDB transaction was running.
     apply(latest.current===snapshot?combined:mergeProfiles(latest.current,combined,snapshot))
    }
    if(result.write)broadcast()
   }
   if(pending.current){
     if(latest.current===saved.current.profile){
      discardPending(user)
      pending.current=false
     }else retainPending(user,saved.current,latest.current)
   }
   setSaveError(false)
  }
  const request=chain.current.then(action)
  chain.current=request.catch(()=>{if(!replacement&&!transform)setSaveError(true)})
  return request
 },[apply,broadcast,onReplace,temporary,user])
 const update=useCallback((fn:Update)=>{
  const value=fn(latest.current)
  if(value===latest.current)return
  apply(value)
  void persist()
 },[apply,persist])
 const flush=useCallback(()=>persist(),[persist])
 const retrySave=useCallback(()=>persist(true),[persist])
 const importRecords=useCallback((transform:Update)=>persist(true,undefined,transform),[persist])
 const replace=useCallback((value:Profile)=>persist(false,value),[persist])
 useEffect(()=>{
  if(temporary)return
  const snapshot=()=>{
   if(latest.current===saved.current.profile&&!pending.current)return
   retainPending(user,saved.current,latest.current)
   pending.current=latest.current!==saved.current.profile
  }
  const refresh=()=>{if(!document.hidden)void persist(true)}
  const visibility=()=>document.hidden?snapshot():refresh()
  try{
   const events=new BroadcastChannel('dayling.profile.'+user)
   events.onmessage=refresh
   channel.current=events
  }catch{/* IDB transactions still serialize writes without messaging. */}
  window.addEventListener('focus',refresh)
  window.addEventListener('pagehide',snapshot)
  window.addEventListener('pageshow',refresh)
  document.addEventListener('visibilitychange',visibility)
  if(pending.current)void persist(true)
  else refresh()
  return ()=>{
   channel.current?.close()
   channel.current=null
   window.removeEventListener('focus',refresh)
   window.removeEventListener('pagehide',snapshot)
   window.removeEventListener('pageshow',refresh)
   document.removeEventListener('visibilitychange',visibility)
  }
 },[user,temporary,persist])
 return {profile,latest,update,flush,replace,importRecords,retrySave,saveError}
}
