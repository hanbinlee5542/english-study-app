import {forStorage} from '../domain/courseRecords'
import {initialProfile,type Profile,type Session} from '../domain/model'
import {verify} from '../domain/backup'

const collections=['attempts','meta','seconds','conflicts'] as const
type Collection=typeof collections[number]
type Block=
 | {kind:'prefs',data:Profile['prefs']}
 | {kind:'session'|'questions',id:string,data:Partial<Session>}
 | {kind:Collection,data:Record<string,unknown>}
export type PartOperation={key:IDBValidKey,data?:Block}

// Composite keys allow a reset to erase one account's blocks in one request.
export const userRange=(user:string)=>IDBKeyRange.bound([user],[user,[]])

export function unpack(legacy:unknown,parts:Block[]):Profile{
 if(!parts.length)return legacy?verify(legacy):initialProfile()
 const p=initialProfile()
 let settings=false
 for(const block of parts){
  if(block.kind==='prefs'){
   p.prefs=block.data
   settings=true
  }else if(block.kind==='session'||block.kind==='questions'){
   if(Object.hasOwn(Object.prototype,block.id))throw Error('세트 이름을 확인해 주세요.')
   p.sessions[block.id]={...p.sessions[block.id],...block.data}
  }else{
   const group=block.kind
   for(const [key,value] of Object.entries(block.data)){
    if(!collections.includes(group)||Object.hasOwn(Object.prototype,key))throw Error('잘못된 기록이에요.')
    ;(p[group] as Record<string,unknown>)[key]=value
   }
  }
 }
 if(!settings)throw Error('기기 설정이 누락됐어요.')
 return verify(p)
}

// Bound write amplification when a single memo, rating or timer changes.
// Object identity is reliable here because all profile edits are immutable.
function bucket(id:string){
 let result=0
 for(let i=0;i<id.length;i++)result=(result*31+id.charCodeAt(i))&63
 return result
}
function modifiedBlocks(kind:Collection,user:string,before:Profile|undefined,after:Profile,ops:PartOperation[]){
 const prev=before?.[kind],next=after[kind]
 if(prev===next)return
 const changes=new Map<number,Record<string,unknown>>()
 const change=(key:string)=>{
  const index=bucket(key)
  if(!changes.has(index))changes.set(index,{})
 }
 for(const id of Object.keys(next))if(next[id]!==prev?.[id])change(id)
 if(prev)for(const id of Object.keys(prev))if(!Object.hasOwn(next,id))change(id)
 if(!changes.size)return
 for(const id of Object.keys(next)){
  const part=changes.get(bucket(id))
  if(part)part[id]=next[id]
 }
 for(const [index,data] of changes){
  const key=[user,kind,index]
  ops.push(Object.keys(data).length?{key,data:{kind,data}}:{key})
 }
}
export function planWrites(user:string,after:Profile,before?:Profile){
 after=forStorage(after)
 if(before)before=forStorage(before)
 const ops:PartOperation[]=[]
 if(!before||before.prefs!==after.prefs)ops.push({key:[user,'prefs'],data:{kind:'prefs',data:after.prefs}})
 for(const kind of collections)modifiedBlocks(kind,user,before,after,ops)
 if(before?.sessions!==after.sessions){
  for(const [id,session] of Object.entries(after.sessions)){
   const prior=before?.sessions[id]
   if(prior===session)continue
   const {pool,poolSenses,queue,...state}=session
   if(!prior||pool!==prior.pool||queue!==prior.queue||poolSenses!==prior.poolSenses){
    ops.push({key:[user,'questions',id],data:{kind:'questions',id,data:{pool,poolSenses,queue}}})
   }
   ops.push({key:[user,'session',id],data:{kind:'session',id,data:state}})
  }
  if(before)for(const id of Object.keys(before.sessions)){
   if(!after.sessions[id])ops.push({key:[user,'questions',id]},{key:[user,'session',id]})
  }
 }
 return ops
}
