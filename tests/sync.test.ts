import {test,expect} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {emptyMeta,initialProfile,type Profile} from '../src/domain/model'
import {type Rpc,mergeProfiles,resolveConflict,changes,emptyStamp,exchange} from '../src/storage/merge'
import {question} from '../src/domain/plan'
import {begin,edit,setSession,submit} from '../src/domain/session'
import {buildProgress} from '../src/domain/progress'
import {baseItems} from '../src/content/bank'
import 'fake-indexeddb/auto'
import {replaceLocal,readProfile,removeProfile,writeLocal,readLocal} from '../src/storage/db'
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
 expect((await db.query("select proname from pg_proc where proname like 'dayling_%' and prosecdef")).rows).toHaveLength(0)
 await db.exec('set role anon')
 await expect(db.query('select * from dayling_private.dayling_documents')).rejects.toThrow(/permission denied/)
 await expect(db.query('select public.dayling_delete_account($1)',[uid1])).rejects.toThrow(/permission denied/)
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
 p1.seconds['2026-12-23-A']=10;p2.seconds['2026-12-23-B']=20
 const pushed=await exchange(p2,second.stamp,rpc)
 const reconciled=await exchange(p1,first.stamp,rpc)
 const after=await exchange(pushed.profile,pushed.stamp,rpc)
 expect(after.profile).toEqual(reconciled.profile)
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
