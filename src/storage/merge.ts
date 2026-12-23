import { emptyMeta,initialProfile, type Attempt, type Meta, type Prefs, type Session, type Profile, type Conflict } from '../domain/model'
import { verify } from './db'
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
export const same=(a:unknown,b:unknown)=>a===b||canonical(a)===canonical(b)
function documents(p:Profile){
 const docs=new Map<string,unknown>([['prefs',p.prefs]])
 for(const type of ['attempts','sessions','meta','seconds'] as const){
  for(const [id,value] of Object.entries(p[type]))docs.set(type+'/'+id,value)
 }
 return docs
}
export function changes(base:Profile,p:Profile){
 const docs=documents(base)
 return Object.fromEntries([...documents(p)].filter(([key,value])=>!same(docs.get(key),value)))
}
export function applyPatch(base:Profile,patch:Patch){
 const merged={...base,meta:{...base.meta},sessions:{...base.sessions},attempts:{...base.attempts},seconds:{...base.seconds}}
 for(const [k,v] of Object.entries(patch)){
  if(k==='prefs'){merged.prefs=v as Prefs;continue}
  const idx=k.indexOf('/')
  if(idx<1)throw new Error('잘못된 동기화 항목')
  const type=k.slice(0,idx)
  const id=k.slice(idx+1)
  if(['__proto__','constructor','prototype'].includes(id)||!id)throw new Error('잘못된 자료 이름')
  switch(type){
   case 'meta':merged.meta[id]=v as Meta;break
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
 for(const k of Object.keys(local) as (keyof T)[]){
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
 return {version:1,prefs:mergeFields(local.prefs,remote.prefs,base.prefs),attempts,sessions,seconds,meta,conflicts}
}
// Import into an existing account appends history. Account settings stay in place
// unless explicitly selected, and simultaneous edits remain available as copies.
export function mergeBackup(current:Profile,imported:Profile,settings=false):Profile{
 const combined=mergeProfiles(imported,current,initialProfile())
 combined.prefs=settings?{...imported.prefs,updated:Date.now()}:current.prefs
 return verify(combined)
}
export function resolveConflict(p:Profile,c:Conflict,useMine:boolean):Profile{
 if(!p.conflicts[c.id]||!p.meta[c.item])return p
 const conflicts={...p.conflicts}
 delete conflicts[c.id]
 return {...p,conflicts,meta:{...p.meta,[c.item]:{...(useMine?c.version:p.meta[c.item]),updated:Date.now()}}}
}
export type Rpc=(revision:number,changes:Patch)=>Promise<{revision:number,accepted:boolean,documents:Patch}>
export async function exchange(initial:Profile,prior:SyncStamp,rpc:Rpc){
 let current=initial
 let stamp=prior
 // A server-side revision check guarantees that concurrent writes are reconciled before retry.
 for(let i=0;i<5;i++){
   const patch=changes(stamp.base,current)
   const result=await rpc(stamp.revision,patch)
   if(result.accepted)return {profile:current,stamp:{base:structuredClone({...current,conflicts:{}}),revision:result.revision,at:Date.now()}}
   if(result.revision<=stamp.revision)throw new Error('동기화 기준 버전을 확인해 주세요.')
   const remote=applyPatch(stamp.base,result.documents)
   current=mergeProfiles(current,remote,stamp.base)
   stamp={revision:result.revision,base:remote,at:prior.at}
 }
 throw new Error('다른 기기가 기록을 저장 중이에요. 잠시 후 다시 시도해 주세요.')
}
