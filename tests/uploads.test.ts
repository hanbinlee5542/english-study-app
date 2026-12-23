import {expect,it} from 'vitest'
import {emptyMeta,initialProfile,type Item,type Profile} from '../src/domain/model'
import {question} from '../src/domain/plan'
import {begin,setSession,submit,edit} from '../src/domain/session'
import {applyPatch,changes,editMeta,emptyStamp,exchange,pendingCounter,type Patch,type Rpc,type SyncResult} from '../src/storage/merge'
import {targetPatchBytes,uploadBatches} from '../src/storage/uploads'
import {verify} from '../src/domain/backup'

function entries(count:number,width=10){
 const p=initialProfile()
 for(let i=0;i<count;i++){
  const custom:Item={id:'user-'+i,en:'sample '+i,ko:'단어 '+i,grade:2,level:2,topic:'내 자료'}
  p.meta[custom.id]={...emptyMeta(),custom,saved:true,memo:'예문 '.repeat(width),updated:1}
 }
 return p
}
function withLesson(p:Profile,idx:number){
 const item=p.meta['user-'+idx].custom!
 const q=question(item,'spelling',[item])
 const s=begin('복습',[q])
 return submit(edit(setSession(p,s),s.id,{draft:item.en}),s.id,q.id,item)
}
// Return just the changes since the requested revision, like dayling_exchange.
// Every accepted batch must also be a readable account for another device.
function mock(){
 let disk=initialProfile()
 const mutations:Patch[]=[]
 const rpc:Rpc=async(expected,patch)=>{
  if(expected!==mutations.length)return {
   accepted:false,revision:mutations.length,documents:Object.assign({},...mutations.slice(expected))
  }
  if(Object.keys(patch).length){
   disk=applyPatch(disk,patch)
   mutations.push(structuredClone(patch))
  }
  return {accepted:true,revision:mutations.length,documents:{}}
 }
 return {rpc,mutations,disk:()=>disk}
}

it('D03, D06 — splits a 10,000-entry import by encoded size, including Korean text and JSON escapes',()=>{
 const p=entries(10000,50)
 p.meta['user-4'].memo='안녕하세요 🌳 "a" \n'.repeat(50)
 const patch=changes(initialProfile(),p)
 const batches=uploadBatches(patch)
 expect(batches.length).toBeGreaterThan(5)
 expect(batches.every(batch=>Buffer.byteLength(JSON.stringify(batch))<=targetPatchBytes)).toBe(true)
 expect(batches.reduce((n,b)=>n+Object.keys(b).length,0)).toBe(10000)
 expect(Object.assign({},...batches)).toEqual(patch)
 expect(uploadBatches({})).toEqual([{}])
})
it('D03 — each revision can be opened, including a lesson with a large answer',async()=>{
 const server=mock()
 const p=withLesson(withLesson(entries(10),1),9)
 const result=await exchange(p,emptyStamp(),server.rpc,{limit:420})
 expect(server.mutations.length).toBeGreaterThan(5)
 expect(result.stamp.revision).toBe(server.mutations.length)
 for(const a of Object.values(p.attempts)){
  const change=server.mutations.find(m=>m['attempts/'+a.id])!
  expect(change['sessions/'+a.session]).toBeDefined()
 }
 expect(server.disk()).toEqual(verify(p))
 expect((await exchange(initialProfile(),emptyStamp(),server.rpc)).profile).toEqual(p)
})

it('D04, D06 — interruption advances only confirmed records and resumes without a repeated upload',async()=>{
 const server=mock(),p=entries(23),prior={...emptyStamp(),at:700}
 let checkpoint!:SyncResult
 const sent:number[]=[]
 await expect(exchange(p,prior,async(revision,patch)=>{
  if(revision===3)throw Error('offline')
  return server.rpc(revision,patch)
 },{limit:700,progress:v=>{if(v)sent.push(v.sent)},interrupted:async value=>{checkpoint=value}})).rejects.toThrow('offline')
 expect(checkpoint.stamp.revision).toBe(3)
 expect(checkpoint.stamp.at).toBe(700)
 expect(checkpoint.stamp.base).toEqual(server.disk())
 expect(checkpoint.profile).toEqual(p)
 expect(sent).toHaveLength(4)
 expect(pendingCounter(checkpoint.stamp.base)(p)).toBe(23-sent.at(-1)!)
 const restored=await exchange(p,checkpoint.stamp,server.rpc,{limit:700})
 expect(restored.stamp.at).toBeGreaterThan(700)
 expect(server.mutations.flatMap(b=>Object.keys(b))).toHaveLength(23)
 expect(server.disk()).toEqual(p)
 expect(pendingCounter(restored.stamp.base)(p)).toBe(0)
})

it('D04 — a remote edit to a confirmed chunk wins while a concurrent pending edit keeps both versions',async()=>{
 const server=mock()
 const p=entries(16)
 let interrupted=false
 const result=await exchange(p,emptyStamp(),async(revision,patch)=>{
  if(!interrupted&&revision===1){
   interrupted=true
   const other=editMeta(server.disk(),'user-0',{memo:'다른 기기에서 고침'},undefined,5)
   const remote=editMeta(other,'user-15',{...p.meta['user-15'],memo:'다른 메모'},undefined,8)
   await server.rpc(revision,changes(server.disk(),remote))
  }
  return server.rpc(revision,patch)
 },{limit:700})
 expect(result.profile.meta['user-0'].memo).toBe('다른 기기에서 고침')
 expect(result.profile.meta['user-15'].memo).toBe('다른 메모')
 expect(Object.values(result.profile.conflicts).map(c=>c.item)).toEqual(['user-15'])
 expect(result.profile).toEqual(server.disk())
 expect((await exchange(initialProfile(),emptyStamp(),server.rpc)).profile).toEqual(result.profile)
})

it('D06 — a lost acknowledgement is resolved on the next exchange without re-creating attempts',async()=>{
 const server=mock()
 const p=withLesson(entries(8),2)
 let checkpoint!:SyncResult
 await expect(exchange(p,emptyStamp(),async(revision,patch)=>{
  const response=await server.rpc(revision,patch)
  if(Object.keys(patch).some(key=>key.startsWith('attempts/')))throw Error('lost reply')
  return response
 },{limit:450,interrupted:async value=>{checkpoint=value}})).rejects.toThrow('lost reply')
 const before=server.mutations.length
 const result=await exchange(checkpoint.profile,checkpoint.stamp,server.rpc)
 expect(server.mutations).toHaveLength(before)
 expect(result.profile).toEqual(p)
 expect(Object.keys(result.profile.attempts)).toHaveLength(1)
})
