import {it,expect} from 'vitest'
import 'fake-indexeddb/auto'
import {emptyMeta,initialProfile,initialConfig,type Decision,type Profile,type Question} from '../src/domain/model'
import {answerId,answerPolicy,assignScope,forStorage,lessonScope,markBridge,onBridge} from '../src/domain/courseRecords'
import {verify} from '../src/domain/backup'
import {begin} from '../src/domain/start'
import {applyPatch,changes,emptyStamp,exchange,pendingCounter,type Patch} from '../src/storage/merge'
import {db,readProfile,readStamp,removeProfile,replaceLocal,saveStamp} from '../src/storage/db'
import {commitLocal} from '../src/storage/replica'
import {userRange} from '../src/storage/parts'

const q=():Question=>({item:'base-apple',sense:'사과',id:crypto.randomUUID(),type:'spelling',retry:0,gap:0,words:[],choices:[]})
const choice:Decision={level:1,start:0,grade:0,at:33,anchor:'p2-a',choice:'advance',carry:[]}
const due:Decision={...choice,grade:2,start:2,anchor:'p2-c',carry:['base-pick|고르다','base-walk|걷다']}
const profile=(...decisions:Decision[]):Profile=>{
 const p=initialProfile()
 p.prefs.decisions=decisions
 p.meta['base-apple']={...emptyMeta(),saved:true,updated:9,tags:['내 단어'],memo:'남겨 둘 내용'}
 return p
}

it('round-trips course choices as v1 metadata, not study cards, and refuses a corrupt course record',()=>{
 const p=profile(choice,due)
 const raw=forStorage(p)
 expect(raw.prefs.decisions).toBeUndefined()
 expect(Object.keys(raw.meta)).toHaveLength(3)
 expect(verify(JSON.parse(JSON.stringify(raw)))).toEqual(p)
 expect(verify(p)).toEqual(p)
 expect(forStorage(p).meta).toBe(raw.meta)
 expect(Object.keys(p.meta)).toEqual(['base-apple'])
 const key=Object.keys(raw.meta).find(k=>k.startsWith('@dayling-'))!
 for(const invalid of [{saved:true},{memo:'invalid'},{tags:['advance']},{tags:['stay','p2-a','item|sense']}]){
  expect(()=>verify({...raw,meta:{...raw.meta,[key]:{...raw.meta[key],...invalid}}})).toThrow()
 }
})

it('keeps the carry path readable after an older parser drops the new fields',()=>{
 const s=begin('이월 학습',[q()])
 assignScope(s,{...initialConfig,grade:3,origin:1,focus:'carry',remainingTotal:44})
 expect(s.criteria?.focus).toBe('remaining')
 delete s.criteria!.origin
 const restored=verify({...initialProfile(),sessions:{[s.id]:s}}).sessions[s.id]
 expect(lessonScope(restored)).toMatchObject({origin:1,grade:3,focus:'carry',remainingTotal:44})
 const normal=begin('남은 문제',[q()])
 assignScope(normal,{...initialConfig,grade:3,origin:1,focus:'remaining'})
 expect(lessonScope(normal)?.focus).toBe('remaining')
})

it('distinguishes a new regular answer, the first 100, a retry and the pre-change app after stripping unknown fields',()=>{
 const prompt=q()
 const get=(id:string)=>answerPolicy({id} as Parameters<typeof answerPolicy>[0])
 expect(get(crypto.randomUUID())).toBeUndefined()
 expect(get(answerId(prompt))).toBe('choice')
 markBridge(prompt)
 delete prompt.bridge
 expect(onBridge(prompt)).toBe(true)
 expect(get(answerId(prompt))).toBe('bridge')
 expect(get(answerId({...prompt,retry:1}))).toBe('choice')
})

it('keeps a synced choice in a new tab and on a fresh device when an old client saves a name',async()=>{
 const user='course-'+crypto.randomUUID()
 const p=profile(choice,due)
 const local=await replaceLocal(user,p)
 const original=changes(initialProfile(),p)
 expect(pendingCounter(initialProfile())(p)).toBe(Object.keys(original).length)
 const replica=applyPatch(initialProfile(),original)
 const patch={prefs:{...forStorage(replica).prefs,name:'구버전',updated:32}}
 const delta=applyPatch(replica,patch)
 const received=applyPatch(initialProfile(),{...original,...patch})
 expect(received).toEqual(delta)
 expect(delta.prefs.decisions).toEqual(p.prefs.decisions)
 expect(delta.prefs.name).toBe('구버전')
 expect(changes(delta,received)).toEqual({})
 expect(pendingCounter(delta)(received)).toBe(0)
 const changed=await commitLocal(user,local,delta)
 expect(changed.write).toBe(true)
 await saveStamp(user,{base:delta,at:1,revision:2})
 const database=await db()
 expect((await database.get('sync',user)).base).toEqual(forStorage(delta))
 expect((await readStamp(user))?.base).toEqual(delta)
 expect(await readProfile(user)).toEqual(delta)
 const blocks=await database.getAll('profiles',userRange(user))
 expect(JSON.stringify(blocks)).toContain('@dayling-course-')
 expect(JSON.stringify(blocks)).not.toContain('decisions')
 await removeProfile(user)
 expect(await database.count('profiles',userRange(user))).toBe(0)
 expect(await readStamp(user)).toBeUndefined()
})

it('merges decisions by path after a conflict and a split transfer without creating duplicate uploads',async()=>{
 const a=profile(choice,due)
 const b=profile({...choice,choice:'stay',at:55},{...due,carry:['base-apple|사과']})
 let server:Patch=changes(initialProfile(),b),revision=1
 const result=await exchange(a,emptyStamp(),async(expected,patch)=>{
  if(expected!==revision)return {accepted:false,revision,documents:server}
  server={...server,...patch}
  revision+=Number(!!Object.keys(patch).length)
  return {accepted:true,revision,documents:{}}
 },{limit:100})
 const read=applyPatch(initialProfile(),server)
 expect(read.prefs.decisions).toEqual([choice,{...due,carry:['base-apple|사과',...due.carry]}])
 expect(result.profile).toEqual(read)
 expect(pendingCounter(result.stamp.base)(read)).toBe(0)
 expect(Object.keys(read.meta)).toEqual(['base-apple'])
})
