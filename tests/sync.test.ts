import {test,expect} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {emptyMeta,initialProfile,type Profile} from '../src/domain/model'
import {type Rpc,mergeProfiles,resolveConflict,changes,emptyStamp,exchange,pendingCounter,editMeta} from '../src/storage/merge'
import {question} from '../src/domain/plan'
import {begin,edit,setSession,submit} from '../src/domain/session'
import {buildProgress} from '../src/domain/progress'
import {baseItems} from '../src/content/bank'
import 'fake-indexeddb/auto'
import {planWrites,userRange} from '../src/storage/parts'
import {db,markErasure,pendingErasures,replaceLocal,readProfile,removeProfile,writeLocal,readLocal,writeParts,readStamp,saveStamp} from '../src/storage/db'
import {commitLocal} from '../src/storage/replica'

const uid1='00000000-0000-4000-8000-000000000001'
const uid2='00000000-0000-4000-8000-000000000002'
const item=baseItems[0]
const q=question(item,'spelling',baseItems)
const s=begin('test',[q])
const initial=setSession(initialProfile(),s)
function answerAt(p:Profile,draft:string,now:number){
 return submit(edit(p,s.id,{draft}),s.id,q.id,item,false,now)
}
test('D03 simultaneous submissions preserve both answers but count the first only',()=>{
 const a=answerAt(initial,'miss',1300)
 const b=answerAt(initial,item.en,1500)
 const out=mergeProfiles(a,b,initial)
 expect(Object.values(out.attempts)).toHaveLength(2)
 expect(buildProgress(out.attempts).all[0].answer).toBe('miss')
 expect(buildProgress(out.attempts).wrong).toHaveLength(1)
 expect(out.sessions[s.id].submitted).toBe(a.sessions[s.id].submitted)
})
test('D04 notes and removal conflicts must preserve both copies without duplication',()=>{
 const p=initialProfile()
 const m={...emptyMeta(),saved:true,memo:'first',updated:1}
 p.meta[item.id]=m
 const a={...p,meta:{[item.id]:{...m,memo:'second',updated:2}}}
 for(const b of [{...m,memo:'third',updated:3},{...m,saved:false,updated:3}]){
  const both=mergeProfiles(a,{...p,meta:{[item.id]:b}},p)
  const c=Object.values(both.conflicts)[0]
  expect(c.version.memo).toBe('second')
  expect(both.meta[item.id]).toEqual(b)
  expect(resolveConflict(both,c,true).meta[item.id].memo).toBe('second')
  expect(resolveConflict(both,c,false).conflicts).toEqual({})
 }
})
test('D02, D05 separate guest, local user and logout data',async()=>{
 await replaceLocal('guest',initial)
 await replaceLocal(uid1,answerAt(initial,'ok',1000))
 expect(Object.values((await readProfile('guest')).attempts)).toHaveLength(0)
 expect(Object.values((await readProfile(uid1)).attempts)).toHaveLength(1)
 expect(await readProfile(uid2)).toEqual(initialProfile())
 await removeProfile(uid1)
 expect(await readProfile(uid1)).toEqual(initialProfile())
 expect(await readProfile('guest')).toEqual(initial)
})
test('D03–06 PostgreSQL migration, offline reverse order, RLS and self deletion',async()=>{
 const db=new PGlite()
 try{
 await db.exec(`
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key);
  insert into auth.users values ('${uid1}'), ('${uid2}');
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('user.id',true),'')::uuid $$;
  grant usage on schema auth to authenticated;
 `)
 const sql=await readFile('supabase/migrations/20261223133039_dayling_account_sync.sql','utf8')
 await db.exec(sql)
 await db.exec(await readFile('supabase/migrations/20261223233643_dayling_exchange_page.sql','utf8'))
 expect((await db.query("select proname from pg_proc where proname like 'dayling_%' and prosecdef")).rows).toHaveLength(0)
 await db.exec('set role anon')
 await expect(db.query('select * from dayling_private.dayling_documents')).rejects.toThrow(/permission denied/)
 await expect(db.query('select public.dayling_delete_account($1)',[uid1])).rejects.toThrow(/permission denied/)
 await expect(db.query('select public.dayling_exchange_page(0,$1,$2,null)',['{}',uid1])).rejects.toThrow(/permission denied/)
 await expect(db.query('select public.dayling_exchange(0,$1,$2)',['{}',uid1])).rejects.toThrow(/permission denied/)
 await db.exec(`reset role; set role authenticated; set "user.id"='${uid1}'`)
 const rpc:Rpc=async(rev,patch)=>{
  const result=await db.query<{payload:Awaited<ReturnType<Rpc>>}>('select public.dayling_exchange($1,$2,auth.uid()) as payload',[rev,JSON.stringify(patch)])
  return result.rows[0].payload
 }
 const first=await exchange(initial,emptyStamp(),rpc)
 const second=await exchange(initialProfile(),emptyStamp(),rpc)
 expect(second.profile.sessions[s.id]).toEqual(initial.sessions[s.id])
 const p1=answerAt(first.profile,'wrong',1000),p2=answerAt(second.profile,item.en,4000)
 p1.meta={...p1.meta,'base-bank':{...emptyMeta(),saved:true,memo:'산책 중 본 강',updated:4}}
 p2.meta={...p2.meta,'base-bank':{...emptyMeta(),saved:true,sense:'강둑',updated:2}}
 p1.seconds={'2026-12-23-A':10};p2.seconds={'2026-12-23-B':20}
 const pushed=await exchange(p2,second.stamp,rpc)
 const reconciled=await exchange(p1,first.stamp,rpc)
 const after=await exchange(pushed.profile,pushed.stamp,rpc)
 expect(after.profile).toEqual(reconciled.profile)
 expect(after.profile.meta['base-bank']).toMatchObject({saved:true,sense:'강둑',memo:'산책 중 본 강'})
 expect(after.profile.seconds).toEqual({'2026-12-23-A':10,'2026-12-23-B':20})
 expect(changes(after.stamp.base,after.profile)).toEqual({})
 expect(Object.keys(after.profile.attempts)).toHaveLength(2)
 expect((await exchange(after.profile,after.stamp,rpc)).stamp.revision).toBe(after.stamp.revision)
 await db.exec(`set "user.id"='${uid2}'`)
 expect((await db.query('select * from dayling_private.dayling_documents')).rows).toHaveLength(0)
 expect((await db.query('update dayling_private.dayling_documents set body=$1 returning owner',['{}'])).rows).toHaveLength(0)
 await expect(db.query('insert into dayling_private.dayling_documents values($1,$2,1,$3)',[uid1,'prefs','{}'])).rejects.toThrow(/security policy/)
 const isolated=await exchange(initialProfile(),emptyStamp(),rpc)
 expect(isolated.profile).toEqual(initialProfile())
 await expect(db.query('select public.dayling_exchange(0,$1,$2)',['{}',uid1])).rejects.toThrow(/Invalid exchange/)
 await expect(db.query('select public.dayling_delete_account($1)',[uid1])).rejects.toThrow(/Authentication required/)
 type Page={accepted:boolean,revision:number,documents:Record<string,unknown>,next_key?:string|null}
 const page=async(expected:number,patch:Record<string,unknown>,owner:string,cursor:string|null=null)=>{
  const result=await db.query<{data:Page}>('select public.dayling_exchange_page($1,$2,$3,$4) as data',[expected,JSON.stringify(patch),owner,cursor])
  return result.rows[0].data
 }
 await expect(page(0,{},uid1)).rejects.toThrow(/Invalid exchange/)
 await expect(page(0,{},uid1,'meta/start')).rejects.toThrow(/Invalid exchange/)
 await expect(page(0,{},uid2,'meta/start')).rejects.toThrow(/Invalid revision/)
 await expect(page(10,{},uid2)).rejects.toThrow(/Invalid revision/)
 const saved=Object.fromEntries(Array.from({length:600},(_,i)=>['meta/단어-'+String(i).padStart(4,'0'),{memo:'메모 '+i}]))
 const sent=await page(0,saved,uid2)
 expect(sent).toMatchObject({revision:1,accepted:true})
 const pA=await page(0,{'meta/unconfirmed':{memo:'건너뛰기'}},uid2)
 expect(pA.accepted).toBe(false)
 expect(Object.keys(pA.documents)).toHaveLength(256)
 expect(pA.next_key).toBe('meta/단어-0255')
 await expect(page(0,{'meta/wrong':{}},uid2,pA.next_key)).rejects.toThrow(/Invalid exchange/)
 const pB=await page(0,{},uid2,pA.next_key)
 expect(pB.next_key).toBe('meta/단어-0511')
 const pC=await page(0,{},uid2,pB.next_key)
 expect(pC.next_key).toBeNull()
 expect({...pA.documents,...pB.documents,...pC.documents}).toEqual(saved)
 const big={memo:'우리말'.repeat(35000)}
 expect((await page(1,{'meta/big1':big,'meta/big2':big},uid2)).revision).toBe(2)
 const large=await page(1,{},uid2)
 expect(large.next_key).toBe('meta/big1')
 expect(Object.keys(large.documents)).toEqual(['meta/big1'])
 const huge={memo:'하'.repeat(180000)}
 await page(2,{'meta/big1':huge,'meta/big2':{}},uid2)
 const over=await page(2,{},uid2)
 expect(over.next_key).toBe('meta/big1')
 expect(over.documents['meta/big1']).toEqual(huge)
 expect((await page(2,{},uid2,over.next_key)).documents).toEqual({'meta/big2':{}})
 expect(await page(3,{},uid2)).toMatchObject({accepted:true,revision:3})
 expect((await rpc(0,{})).documents['meta/unconfirmed']).toBeUndefined()
 await db.exec('select public.dayling_delete_account(auth.uid()); reset role;')
 expect((await db.query('select id from auth.users')).rows).toEqual([{id:uid1}])
 expect((await db.query('select * from dayling_private.dayling_documents')).rows.length).toBeGreaterThan(1)
 }finally{await db.close()}
},30000)
test('D03–05 independent transactions reconcile concurrent writes, rollback and respect reset',async()=>{
 const user='concurrent-local'
 const start=await replaceLocal(user,initial)
 const first=answerAt(initial,'try',1234)
 const writes=await Promise.all([
   commitLocal(user,start,first),
   commitLocal(user,start,{...initial,prefs:{...initial.prefs,goal:50,updated:3}}),
   commitLocal(user,start,{...initial,prefs:{...initial.prefs,name:'선호',updated:4}})
 ])
 expect(writes.every(result=>result.write)).toBe(true)
 const combined=await readLocal(user)
 expect(combined.revision).toBe(4)
 expect(combined.profile.prefs).toMatchObject({name:'선호',goal:50})
 expect(combined.profile.attempts).toEqual(first.attempts)
 await expect(writeLocal(async tx=>{
   await tx.objectStore('profiles').put(initialProfile(),user)
   throw new DOMException('Full','QuotaExceededError')
 })).rejects.toMatchObject({name:'QuotaExceededError'})
 expect(await readLocal(user)).toEqual(combined)
 await removeProfile(user)
 const stale=await commitLocal(user,combined,first)
 expect(stale).toMatchObject({replaced:true,write:false})
 expect(stale.snapshot.profile).toEqual(initialProfile())
 expect(await readLocal(user)).toEqual(stale.snapshot)
})
test('D04 a resolved edit stays resolved when another tab updates unrelated fields',async()=>{
 const user='concurrent-memo'
 const p=initialProfile()
 const note={...emptyMeta(),saved:true,memo:'원문',updated:10}
 p.meta[item.id]=note
 const before=await replaceLocal(user,p)
 const change=(memo:string,updated:number)=>({...p,meta:{[item.id]:{...note,memo,updated}}})
 await Promise.all([commitLocal(user,before,change('갑',12)),commitLocal(user,before,change('을',13))])
 const both=await readLocal(user)
 const conflict=Object.values(both.profile.conflicts)[0]
 expect(conflict.version.memo).not.toBe(both.profile.meta[item.id].memo)
 await commitLocal(user,both,resolveConflict(both.profile,conflict,true))
 const {snapshot:{profile}}=await commitLocal(user,both,{...both.profile,prefs:{...p.prefs,goal:45,updated:20}})
 expect(profile.conflicts).toEqual({})
 expect(profile.meta[item.id].memo).toBe(conflict.version.memo)
 expect(profile.prefs.goal).toBe(45)
})
test('D01, D05 migration keeps legacy data on interruption and removes all parts on account deletion',async()=>{
 const user='legacy-reader'
 const other='legacy-reader-2'
 const storage=await db()
 await storage.put('profiles',initial,user)
 const before=await readLocal(user)
 expect(before.profile).toEqual(initial)
 const drafted=edit(initial,s.id,{draft:'keep typing'})
 await expect(writeLocal(async tx=>{
   await writeParts(tx.objectStore('profiles'),user,drafted)
   throw new Error('rollback')
 })).rejects.toThrow('rollback')
 expect(await storage.get('profiles',user)).toEqual(initial)
 expect(await storage.getAll('profiles',userRange(user))).toHaveLength(0)
 await commitLocal(user,before,drafted)
 expect(await readProfile(user)).toEqual(drafted)
 expect(await storage.get('profiles',user)).toBeUndefined()
 const parts=await storage.getAll('profiles',userRange(user))
 expect(parts.map(p=>p.kind).sort()).toEqual(['prefs','questions','session'])
 await replaceLocal(other,initial)
 await removeProfile(user)
 expect(await storage.getAll('profiles',userRange(user))).toHaveLength(0)
 expect(await readProfile(other)).toEqual(initial)
})
test('D06 draft and hint writes never serialize the vocabulary, past attempts or question queue',()=>{
 const p=setSession(initial,{...s,pool:Array.from({length:10000},(_,i)=>String(i))})
 const draft=edit(p,s.id,{draft:'start',hints:['글자']})
 const operations=planWrites('guest',draft,p)
 expect(operations).toHaveLength(1)
 expect(operations[0].data).toMatchObject({kind:'session',data:{draft:'start',hints:['글자']}})
 expect(operations[0].data?.data).not.toHaveProperty('queue')
 expect(operations[0].data?.data).not.toHaveProperty('pool')
})
test('D04 all devices retain both conflicting notes and a decision propagates without reviving the copy',async()=>{
 let revision=0
 let docs:Record<string,unknown>={}
 const rpc:Rpc=async(r,patch)=>{
   if(r!==revision)return {accepted:false,revision,documents:structuredClone(docs)}
   if(Object.keys(patch).length){
    revision++
    docs={...docs,...structuredClone(patch)}
   }
   return {accepted:true,revision,documents:{}}
 }
 const start=editMeta(initialProfile(),item.id,{saved:true,memo:'원본'},undefined,1)
 const one=await exchange(start,emptyStamp(),rpc)
 const two=await exchange(initialProfile(),emptyStamp(),rpc)
 const edited=await exchange(editMeta(one.profile,item.id,{memo:'첫 기기'},undefined,2),one.stamp,rpc)
 const combined=await exchange(editMeta(two.profile,item.id,{memo:'다른 기기'},undefined,3),two.stamp,rpc)
 expect(Object.keys(combined.profile.conflicts)).toHaveLength(1)
 const third=await exchange(initialProfile(),emptyStamp(),rpc)
 expect(third.profile).toEqual(combined.profile)
 const c=Object.values(third.profile.conflicts)[0]
 const resolve=resolveConflict(third.profile,c,true)
 const counter=pendingCounter(third.stamp.base)
 expect(counter(third.profile)).toBe(0)
 expect(counter(resolve)).toBe(1)
 expect(counter(setSession(resolve,s))).toBe(2)
 const resolved=await exchange(resolve,third.stamp,rpc)
 expect(resolved.profile.meta[item.id].memo).toBe('다른 기기')
 for(const prior of [edited,combined]){
   const next=await exchange(prior.profile,prior.stamp,rpc)
   expect(next.profile).toEqual(resolved.profile)
   expect(next.profile.conflicts).toEqual({})
   expect(next.stamp.revision).toBe(resolved.stamp.revision)
 }
})
test('D05 — completed deletion prevents later writes and only confirmed accounts can be cleaned up',async()=>{
 const account='00000000-0000-4000-8000-000000000099'
 const other='00000000-0000-4000-8000-000000000098'
 const local=await replaceLocal(account,initial)
 await replaceLocal(other,initial)
 const stamp={...emptyStamp(),base:initial}
 await saveStamp(account,stamp)
 await expect(markErasure('guest')).rejects.toThrow()
 await expect(removeProfile('guest','retry')).rejects.toThrow()
 await removeProfile(other,'retry')
 expect(await readProfile(other)).toEqual(initial)
 await markErasure(account)
 expect(await pendingErasures()).toEqual([account])
 expect(await readStamp(account)).toBeUndefined()
 expect(await readProfile(account)).toEqual(initialProfile())
 expect((await commitLocal(account,local,initial)).write).toBe(false)
 expect(await saveStamp(account,{...stamp,revision:2})).toBe(false)
 await expect(replaceLocal(account,initial)).rejects.toThrow('이미 삭제한 계정')
 await removeProfile(account,'retry')
 expect(await pendingErasures()).toEqual([])
 await removeProfile(account,'retry')
 const cleared=await readLocal(account)
 expect(cleared.erased).toBe(true)
 expect((await commitLocal(account,cleared,initial)).write).toBe(false)
 expect(await saveStamp(account,{...stamp,revision:3})).toBe(false)
 expect(await (await db()).get('sync',account)).toBeUndefined()
 expect(await readProfile(other)).toEqual(initial)
 await removeProfile(other)
})

test('D03 a slow response cannot move another tab back to an older server revision',async()=>{
 const user='stamps-in-flight'
 const fresh={revision:5,at:200,base:initial}
 const older={revision:3,at:240,base:initialProfile()}
 expect(await saveStamp(user,fresh)).toBe(true)
 expect(await saveStamp(user,older)).toBe(false)
 expect(await saveStamp(user,{...fresh,at:100})).toBe(false)
 expect(await readStamp(user)).toEqual(fresh)
 await saveStamp(user,{...fresh,at:260})
 expect(await readStamp(user)).toEqual({...fresh,at:260})
 const same=await (await db()).get('sync',user)
 expect(same.at).toBe(200)
 await removeProfile(user)
 expect(await readStamp(user)).toBeUndefined()
 expect(await saveStamp(user,emptyStamp())).toBe(true)
})
