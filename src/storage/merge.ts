import {forStorage} from '../domain/courseRecords'
import { emptyMeta,initialProfile, type Attempt, type Meta, type Prefs, type Session, type Profile, type Conflict } from '../domain/model'
import { verify } from './db'
import {preserveDecisions} from '../domain/promotionDecisions'
import {uploadBatches} from './uploads'
import { compare } from '../domain/progress'
export type SyncStamp={revision:number,base:Profile,at:number}
export type Patch=Record<string,unknown>
export function emptyStamp():SyncStamp{return {revision:0,base:initialProfile(),at:0}}
function canonical(value:unknown):string{
 if(value!==null&&typeof value==='object'){
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']'
  const doc=value as Record<string,unknown>
  return '{'+Object.keys(doc).sort().filter(k=>doc[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical(doc[k])).join(',')+'}'
 }
 return JSON.stringify(value)
}
export function same(a:unknown,b:unknown):boolean{
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]))
 const left=a as Record<string,unknown>,right=b as Record<string,unknown>
 for(const key of Object.keys(left))if(!same(left[key],right[key]))return false
 for(const key of Object.keys(right))if(right[key]!==undefined&&!Object.hasOwn(left,key))return false
 return true
}
const groups=['attempts','sessions','meta','seconds'] as const
type Group=typeof groups[number]
type Note=Meta&{copies?:Record<string,Conflict>}
function notes(p:Profile):Record<string,Note>{
 const conflicts=Object.values(p.conflicts)
 if(!conflicts.length)return p.meta
 const result:Record<string,Note>={...p.meta}
 for(const c of conflicts){
   if(!result[c.item].copies)result[c.item]={...result[c.item],copies:{}}
   result[c.item].copies![c.id]=c
 }
 return result
}
function differences(type:Group,base:Profile,p:Profile,patch?:Patch){
 if(base[type]===p[type]&&(type!=='meta'||base.conflicts===p.conflicts))return 0
 const prev=type==='meta'?notes(base):base[type]
 const next=type==='meta'?notes(p):p[type]
 let count=0
 for(const id of Object.keys(next)){
  if(same(prev[id],next[id]))continue
  if(patch)patch[type+'/'+id]=next[id]
  count++
 }
 return count
}
export function changes(base:Profile,p:Profile){
 base=forStorage(base)
 p=forStorage(p)
 const patch:Patch={}
 if(!same(base.prefs,p.prefs))patch.prefs=p.prefs
 for(const type of groups)differences(type,base,p,patch)
 return patch
}
// Reuse counts for immutable sections. A typed letter changes one session, not the vocabulary.
export function pendingCounter(base:Profile){
 base=forStorage(base)
 const cache=new Map<Group,{value:unknown,extra:unknown,count:number}>()
 return (p:Profile)=>{
   p=forStorage(p)
   let total=Number(!same(base.prefs,p.prefs))
   for(const type of groups){
    const previous=cache.get(type)
    const value=p[type],extra=type==='meta'?p.conflicts:undefined
    if(previous&&previous.value===value&&previous.extra===extra)total+=previous.count
    else{
      const count=differences(type,base,p)
      cache.set(type,{value,extra,count})
      total+=count
    }
   }
   return total
 }
}
export function applyPatch(base:Profile,patch:Patch){
 base=forStorage(base)
 const merged={...base,conflicts:{...base.conflicts},meta:{...base.meta},sessions:{...base.sessions},attempts:{...base.attempts},seconds:{...base.seconds}}
 for(const c of Object.values(base.conflicts)){
   if(Object.hasOwn(patch,'meta/'+c.item))delete merged.conflicts[c.id]
 }
 for(const [k,v] of Object.entries(patch)){
  if(k==='prefs'){merged.prefs=v as Prefs;continue}
  const idx=k.indexOf('/')
  if(idx<1)throw new Error('잘못된 동기화 항목')
  const type=k.slice(0,idx)
  const id=k.slice(idx+1)
  if(['__proto__','constructor','prototype'].includes(id)||!id)throw new Error('잘못된 자료 이름')
  switch(type){
   case 'meta':{
    const {copies,...body}=v as Note
    merged.meta[id]=body
    if(copies){
      for(const [key,c] of Object.entries(copies)){
        if(key!==c.id||id!==c.item||Object.hasOwn(Object.prototype,key))throw new Error('보관 사본이 일치하지 않아요.')
        merged.conflicts[key]=c
      }
    }
    break
   }
   case 'sessions':merged.sessions[id]=v as Session;break
   case 'attempts':merged.attempts[id]=v as Attempt;break
   case 'seconds':merged.seconds[id]=v as number;break
   default:throw new Error('지원하지 않는 자료 유형')
  }
 }
 return verify(merged)
}
function latest<T extends {updated:number}>(a:T,b:T){
 if(a.updated!==b.updated)return a.updated>b.updated?a:b
 return canonical(a)>canonical(b)?a:b
}
function mergeFields<T extends {updated:number}>(local:T,remote:T,base:T|undefined):T{
 const result={...latest(local,remote)}
 const fields=new Set([...Object.keys(local),...Object.keys(remote)] as (keyof T)[])
 for(const k of fields){
   if(k==='updated')continue
   if(same(local[k],base?.[k]))result[k]=remote[k]
   else if(same(remote[k],base?.[k]))result[k]=local[k]
 }
 return result
}
function mergeSession(a:Session,b:Session,attempts:Record<string,Attempt>){
 const deep=a.cursor>b.cursor?a:b
 const pick=a.finished||b.finished?(a.finished&&b.finished?latest(a,b):a.finished?a:b):a.cursor===b.cursor?latest(a,b):deep
 const qid=pick.queue[pick.cursor].id
 const candidates=Object.values(attempts).filter(x=>x.qid===qid).sort(compare)
 const submitted=candidates[0]?.id
 if(!submitted||submitted===pick.submitted)return pick
 return {...pick,submitted,draft:attempts[submitted].answer}
}
function combineMeta(id:string,m:Meta,r:Meta|undefined,ancestor:Meta|undefined,conflicts:Profile['conflicts']):Meta{
 if(!r||same(r,ancestor)||same(r,m))return m
 if(same(m,ancestor))return r
 const base=ancestor??emptyMeta()
 const changed=(field:keyof Meta)=>!same(m[field],r[field])&&!same(m[field],base[field])&&!same(r[field],base[field])
 const deletion=!!m.deleted!==!!r.deleted||m.saved!==r.saved&&base.saved
 const merged=mergeFields(m,r,base)
 // Completing two meanings of the same word on different devices must not
 // discard one of them. A missing entry is also a deliberate return to auto.
 if(changed('manualBySense')&&!deletion){
  const states=(meta:Meta)=>new Map(meta.manualBySense?.map(({sense,state})=>[sense,state]))
  const before=states(base),local=states(m),remote=states(r)
  const preferred=latest(m,r)===m?local:remote
  const senses=new Set([...local.keys(),...remote.keys()])
  merged.manualBySense=[...senses].sort().flatMap(sense=>{
   const value=before.get(sense),a=local.get(sense),b=remote.get(sense)
   const state=a===value?b:b===value?a:preferred.get(sense)
   return state===undefined?[]:[{sense,state}]
  })
 }
 if(!changed('memo')&&!changed('custom')&&!deletion)return merged
 const version=deletion?m:{...merged,memo:changed('memo')?m.memo:merged.memo,custom:changed('custom')?m.custom:merged.custom,updated:m.updated}
 const visible=deletion?r:{...merged,memo:changed('memo')?r.memo:merged.memo,custom:changed('custom')?r.custom:merged.custom,updated:r.updated}
 const prefix=id+'@'+m.updated
 let conflictId=prefix,n=0
 while(conflicts[conflictId]&&!same(conflicts[conflictId].version,version))conflictId=prefix+'-'+(++n)
 conflicts[conflictId]={id:conflictId,item:id,version}
 return visible
}
export function editMeta(p:Profile,id:string,patch:Partial<Meta>,editing?:Meta,now=Date.now()):Profile{
 const current=p.meta[id]
 // A stale detail sheet must not turn a deletion marker into a bookmark.
 // An in-progress edit with an explicit ancestor is saved as a conflict.
 if(current?.deleted&&(!editing||editing.deleted))return p
 const revision={...(editing??current??emptyMeta()),...patch,updated:now}
 const conflicts={...p.conflicts}
 const next=editing?combineMeta(id,revision,current,editing,conflicts):revision
 return {...p,conflicts,meta:{...p.meta,[id]:next}}
}
// An immutable history preserves competing submissions. Reports choose the first answer per question.
export function mergeProfiles(local:Profile,remote:Profile,base:Profile):Profile{
 const attempts={...remote.attempts}
 const sessions={...remote.sessions}
 const seconds={...remote.seconds}
 const meta={...remote.meta}
 const conflicts={...remote.conflicts,...local.conflicts}
 for(const id of Object.keys(base.conflicts)){
   if(!local.conflicts[id]||!remote.conflicts[id])delete conflicts[id]
 }
 for(const [id,a] of Object.entries(local.attempts)) attempts[id]=attempts[id]?latest(a,attempts[id]):a
 for(const [id,s] of Object.entries(local.sessions)){
   const r=sessions[id]
   sessions[id]=r&&!same(s,r)?mergeSession(s,r,attempts):s
 }
 for(const [id,t] of Object.entries(local.seconds))seconds[id]=Math.max(seconds[id]??0,t)
 for(const [id,m] of Object.entries(local.meta)){
   meta[id]=combineMeta(id,m,meta[id],base.meta[id],conflicts)
 }
 const prefs=preserveDecisions(mergeFields(local.prefs,remote.prefs,base.prefs),local.prefs,remote.prefs,base.prefs)
 return {version:1,prefs,attempts,sessions,seconds,meta,conflicts}
}
// Import into an existing account appends history. Account settings stay in place
// unless explicitly selected, and simultaneous edits remain available as copies.
export function mergeBackup(current:Profile,imported:Profile,settings=false):Profile{
 const combined=mergeProfiles(imported,current,initialProfile())
 combined.prefs=preserveDecisions(settings?{...imported.prefs,updated:Date.now()}:current.prefs,combined.prefs)
 return verify(combined)
}
export function resolveConflict(p:Profile,c:Conflict,useMine:boolean):Profile{
 if(!p.conflicts[c.id]||!p.meta[c.item])return p
 const conflicts={...p.conflicts}
 delete conflicts[c.id]
 return {...p,conflicts,meta:{...p.meta,[c.item]:{...(useMine?c.version:p.meta[c.item]),updated:Date.now()}}}
}
export type Rpc=(revision:number,changes:Patch)=>Promise<{revision:number,accepted:boolean,documents:Patch}>
export type SyncResult={profile:Profile,stamp:SyncStamp}
export type TransferProgress={sent:number,total:number}
type TransferOptions={
 limit?:number
 progress?:(value:TransferProgress|undefined)=>void
 interrupted?:(saved:SyncResult)=>Promise<void>
}
export async function exchange(initial:Profile,prior:SyncStamp,rpc:Rpc,options:TransferOptions={}):Promise<SyncResult>{
 let current=initial
 let stamp=prior
 // Successful batches don't consume conflict retries. Newer remote changes
 // must be compared with the actual accepted prefix, not our old baseline.
 for(let i=0;i<5;i++){
   const patch=changes(stamp.base,current)
   const batches=uploadBatches(patch,options.limit)
   const total=Object.keys(patch).length
   const accepted:Patch={}
   let revision=stamp.revision,sent=0
   const checkpoint=():SyncStamp=>revision===stamp.revision?stamp:{
     base:applyPatch(stamp.base,accepted),revision,at:prior.at
   }
   try{
    for(const batch of batches){
     options.progress?.(batches.length>1?{sent,total}:undefined)
     const result=await rpc(revision,batch)
     if(!Number.isSafeInteger(result.revision))throw Error('동기화 버전을 확인할 수 없어요.')
     if(!result.accepted){
       if(result.revision<=revision)throw Error('동기화 기준 버전을 확인해 주세요.')
       const base=checkpoint().base
       const remote=applyPatch(base,result.documents)
       current=mergeProfiles(current,remote,base)
       stamp={revision:result.revision,base:remote,at:prior.at}
       break
     }
     const count=Object.keys(batch).length
     if(result.revision!==revision+Number(count>0))throw Error('저장된 변경분을 확인할 수 없어요.')
     sent+=count
     revision=result.revision
     if(sent===total)return {profile:current,stamp:{base:structuredClone(current),revision,at:Date.now()}}
     Object.assign(accepted,batch)
    }
   }catch(error){
    // Keep the full local work. Only advance the confirmed server copy.
    // Last completed sync time changes only after every batch has succeeded.
    if(revision>prior.revision&&options.interrupted)await options.interrupted({profile:current,stamp:checkpoint()})
    throw error
   }
 }
 if(options.interrupted&&stamp.revision>prior.revision)await options.interrupted({profile:current,stamp})
 throw Error('다른 기기가 기록을 저장 중이에요. 잠시 후 다시 시도해 주세요.')
}
