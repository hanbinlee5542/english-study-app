import {expect,it} from 'vitest'
import 'fake-indexeddb/auto'
import {emptyMeta,initialProfile,type Profile} from '../src/domain/model'
import {applyRevisions,organizePreview,tagNames,type Revision} from '../src/storage/organize'
import {commitLocal} from '../src/storage/replica'
import {readLocal,replaceLocal} from '../src/storage/db'
import {editMeta} from '../src/storage/merge'

function example(){
 const p=initialProfile()
 p.meta.a={...emptyMeta(),saved:true,memo:'첫 메모',folder:'읽기',tags:['여행'],manual:4,sense:'은행'}
 p.meta.b={...emptyMeta(),saved:true,folder:'듣기',favorite:true,tags:['여행','날씨'],known:true}
 p.meta.c={...emptyMeta(),saved:false}
 return p
}
const ids=new Set(['a','b','c','none'])

it('C03 preview shows only real changes, preserving meaning, progress and notes',()=>{
 const p=example()
 expect(tagNames('하나, 둘, ,#하나#셋')).toEqual(['하나','둘','셋'])
 const preview=organizePreview(p.meta,ids,{kind:'addTags',tags:['날씨','여행']})
 expect(preview.map(r=>r.id)).toEqual(['a'])
 const changed=applyRevisions(p,preview,50)
 expect(changed.profile.meta.a).toEqual({...p.meta.a,updated:50,tags:['여행','날씨']})
 expect(changed.profile.meta.b).toBe(p.meta.b)
 expect(changed.profile.attempts).toBe(p.attempts)
 expect(applyRevisions(changed.profile,changed.undo,55).profile.meta.a).toEqual({...p.meta.a,updated:55})
 expect(organizePreview(p.meta,ids,{kind:'move',folder:'  '})).toHaveLength(0)
 expect(organizePreview(p.meta,ids,{kind:'star'}).map(v=>v.id)).toEqual(['a'])
 expect(organizePreview(p.meta,ids,{kind:'unstar'}).map(v=>v.id)).toEqual(['b'])
 const remove=organizePreview(p.meta,ids,{kind:'removeTags',tags:['여행']})
 expect(remove.map(v=>v.after.tags)).toEqual([[],['날씨']])
 const off=applyRevisions(p,organizePreview(p.meta,ids,{kind:'unsave'}),1)
 expect(off.profile.meta.a).toEqual({...p.meta.a,saved:false,updated:1})
 expect(p.meta.a.saved).toBe(true)
 expect(applyRevisions(off.profile,off.undo,2).profile.meta.b).toEqual({...p.meta.b,updated:2})
})
it('D04 compares to the newest IDB state before updating, undo or reset, even without tab events',async()=>{
 const user='organize-tabs'
 const base=await replaceLocal(user,example())
 const move=organizePreview(base.profile.meta,ids,{kind:'move',folder:'등굣길'})
 await commitLocal(user,base,editMeta(base.profile,'a',{memo:'다른 창'},undefined,30))
 let undo:Revision[]=[]
 const submit=(rows:Revision[])=>(current:Profile)=>{
  const next=applyRevisions(current,rows,40)
  undo=next.undo
  return next.profile
 }
 const {snapshot}=await commitLocal(user,base,base.profile,submit(move))
 expect(snapshot.profile.meta.a).toMatchObject({folder:'읽기',memo:'다른 창'})
 expect(snapshot.profile.meta.b.folder).toBe('등굣길')
 expect(undo.map(v=>v.id)).toEqual(['b'])
 await commitLocal(user,snapshot,editMeta(snapshot.profile,'b',{folder:'직장'},undefined,77))
 const restored=await commitLocal(user,snapshot,snapshot.profile,submit(undo))
 expect(restored.write).toBe(false)
 expect(undo).toEqual([])
 expect((await readLocal(user)).profile.meta.b.folder).toBe('직장')
 await replaceLocal(user,initialProfile())
 const stale=await commitLocal(user,base,base.profile,()=>{throw Error('stale write')})
 expect(stale.replaced).toBe(true)
 expect(stale.snapshot.profile.meta).toEqual({})
})
it('C03 prepares a batch of ten thousand changes without losing untouched metadata',()=>{
 const p=initialProfile()
 for(let i=0;i<10000;i++)p.meta[i]={...emptyMeta(),saved:true,memo:String(i)}
 const batch=organizePreview(p.meta,new Set(Object.keys(p.meta)),{kind:'move',folder:'매일'})
 const result=applyRevisions(p,batch)
 expect(result.undo).toHaveLength(10000)
 expect(result.profile.meta[9976]).toMatchObject({memo:'9976',folder:'매일'})
 expect(p.meta[9976].folder).toBe('기본')
})
