import {test,expect} from 'vitest'
import {randomUUID} from 'node:crypto'
import {betaFixture} from './betaFixture'

async function inbox(){
 const f=await betaFixture()
 const reserve=(op:string,email:string,version:number|null=null,id:string|null=randomUUID())=>
  f.value('public.dayling_reserve_invite($1,$2,$3,$4)',[op,email,version,id])
 const finish=(id:string,result:string)=>f.value('public.dayling_finish_invite($1,$2)',[id,result])
 const age=async(seconds=61)=>{
  await f.set('root')
  await f.db.query("update dayling_private.beta_invite_mail set requested=requested-$1*interval '1 second'",[seconds])
  await f.set(f.owner)
 }
 return {...f,reserve,finish,age}
}

test('invitation RPCs require a current production operator and broker-only completion',async()=>{
 const {db,owner,tester,person,set,value,enter,setRelease,exchange,access,reserve,finish,manage}=await inbox()
 try{
  const id=randomUUID(),alice=person('alice@example.test')
  await set('anon')
  await expect(reserve('enroll',alice.name)).rejects.toThrow(/permission denied/)
  await expect(finish(id,'accepted')).rejects.toThrow(/permission denied/)
  await enter(owner)
  expect(await reserve('enroll',alice.name)).toEqual({error:'unavailable'})
  await setRelease('check')
  await enter(tester)
  await expect(reserve('enroll',alice.name)).rejects.toThrow(/Operation denied/)
  await setRelease('beta')
  await set(owner)
  expect(await access(owner)).toMatchObject({allowed:true,admin:true})
  expect(await exchange(owner,{'meta/operator':{memo:'private progress'}})).toMatchObject({accepted:true})
  await expect(value('(select count(*) from dayling_private.beta_invite_mail)')).rejects.toThrow(/permission denied/)
  for(const email of ['invalid','a@@example.test','a..b@example.test','.a@example.test','a.@example.test',
    'a@-example.test','a@example..test','a@example.test.','a@localhost','a@example.test,other@example.test',
    'a@example.test\r\n','a'.repeat(65)+'@example.test','user@'+'a'.repeat(64)+'.test']){
   expect(await reserve('enroll',email),email).toEqual({error:'invalid'})
  }
  expect(await reserve('enroll',alice.name,null,null)).toEqual({error:'invalid'})
  expect(await reserve('enroll',alice.name,1)).toEqual({error:'invalid'})
  expect(await reserve('resend',alice.name)).toEqual({error:'invalid'})
  expect(await reserve('resend',owner.name,1)).toEqual({error:'stale'})
  expect(await reserve('enroll',tester.name)).toEqual({error:'duplicate'})
  expect(await reserve('resend',tester.name,1)).toEqual({error:'stale'})
  expect((await manage()).members).toHaveLength(0)
  expect(await reserve('enroll',' ALICE@EXAMPLE.TEST ',null,id)).toEqual({send:true,address:alice.name,request_id:id})
  expect(await reserve('enroll',alice.name,null,id)).toEqual({error:'already'})
  expect(await reserve('enroll','other@example.test',null,id)).toEqual({error:'already'})
  expect(await reserve('enroll',alice.name)).toEqual({error:'duplicate'})
  expect(await reserve('resend',alice.name,1)).toEqual({error:'cooldown'})
  expect(await manage()).toMatchObject({reserved:3,inviteReserved:1,inviteLimit:20,mailLimit:120,
   members:[{version:1,address:alice.name,status:'waiting',mail:'pending',mailAt:expect.any(String),retryAt:expect.any(String)}]})
  expect(JSON.stringify(await manage())).not.toContain('private progress')
  await expect(finish(id,'accepted')).rejects.toThrow(/permission denied/)
  await set('service_role')
  await expect(reserve('enroll',alice.name)).rejects.toThrow(/permission denied/)
  expect(await finish(id,'delivered')).toBe(false)
  expect(await finish(id,'accepted')).toBe(true)
  expect(await finish(id,'failed')).toBe(false)
  await enter(alice) // The invitation did not create an auth challenge or delay sign-in.
  expect(await access(alice)).toMatchObject({allowed:true,admin:false})
  await expect(reserve('resend',alice.name,1)).rejects.toThrow(/Operation denied/)
  await expect(reserve('enroll','friend@example.test')).rejects.toThrow(/Operation denied/)
  await expect(finish(id,'failed')).rejects.toThrow(/permission denied/)
  await set(owner)
  expect(await manage()).toMatchObject({members:[{status:'active',mail:'accepted'}]})
  expect(await exchange(owner)).toMatchObject({documents:{'meta/operator':{memo:'private progress'}}})
  await set('root')
  await db.query('delete from auth.sessions where id=$1',[owner.session])
  await set(owner)
  await expect(reserve('resend',alice.name,1)).rejects.toThrow(/Operation denied/)
 }finally{await db.close()}
},40000)

test('failure, lost response, revoke and restoration preserve the exact seat and learning history',async()=>{
 const {db,setRelease,owner,set,person,manage,enter,exchange,access,reserve,finish,age,expireCooldown}=await inbox()
 try{
  await setRelease('beta')
  await enter(owner)
  const alice=person("a+b@example.test"),first=randomUUID()
  expect(await reserve('enroll',alice.name,null,first)).toMatchObject({send:true})
  await set('service_role')
  expect(await finish(first,'failed')).toBe(true)
  await set(owner)
  expect(await manage()).toMatchObject({failed:1,members:[{version:1,mail:'failed',status:'waiting'}]})
  expect(await reserve('enroll',alice.name)).toEqual({error:'duplicate'})
  expect(await reserve('resend',alice.name,1)).toEqual({error:'cooldown'})
  await age()
  const retry=randomUUID()
  expect(await reserve('resend',alice.name,1,retry)).toEqual({send:true,address:alice.name,request_id:retry})
  await age()
  expect(await manage()).toMatchObject({inviteReserved:2,members:[{version:1,mail:'unknown'}]})
  expect(await reserve('resend',alice.name,1,retry)).toEqual({error:'already'})
  await enter(alice)
  const doc={'meta/sun':{memo:'saved'}}
  expect(await exchange(alice,doc)).toMatchObject({accepted:true,revision:1})
  await set(owner)
  expect((await manage('revoke',alice.name,1)).members[0].status).toBe('revoked')
  expect(await reserve('resend',alice.name,2)).toEqual({error:'stale'})
  expect(await reserve('restore',alice.name,1)).toEqual({error:'stale'})
  const restore=randomUUID()
  expect(await reserve('restore',alice.name,2,restore)).toMatchObject({send:true})
  expect(await reserve('restore',alice.name,2,restore)).toEqual({error:'already'})
  expect(await reserve('restore',alice.name,2)).toEqual({error:'stale'})
  await set('service_role')
  expect(await finish(retry,'accepted')).toBe(true)
  expect(await finish(restore,'unknown')).toBe(true)
  await set(owner)
  expect(await manage()).toMatchObject({inviteReserved:3,members:[{version:3,status:'waiting',mail:'unknown'}]})
  await set(alice)
  expect(await access(alice)).toEqual({allowed:false})
  await expireCooldown()
  const restored={...alice,session:randomUUID()}
  await enter(restored)
  expect(await exchange(restored)).toMatchObject({documents:doc})
  await set(owner)
  await manage('revoke',alice.name,3)
  expect(await reserve('restore',alice.name,4)).toEqual({error:'cooldown'})
 }finally{await db.close()}
},40000)

test('invite limits are counted with login mail, preserve a login slot and reject excess registrations atomically',async()=>{
 const {db,setRelease,owner,set,person,manage,enter,reserve,age,code}=await inbox()
 try{
  await setRelease('beta')
  await enter(owner)
  const a=person('a@example.test'),b=person('b@example.test')
  const configure=async(friends:number,total:number,blocked=false)=>{
   await set('root')
   await db.query("update dayling_private.beta_settings set max_friends=$1,daily_messages=$2,report=jsonb_set(report,'{quotaBlocked}',$3::jsonb)",[friends,total,JSON.stringify(blocked)])
   await set(owner)
  }
  await configure(1,3,true)
  expect(await reserve('enroll',a.name)).toEqual({error:'limited'})
  expect((await manage()).members).toHaveLength(0)
  await configure(1,3)
  expect(await reserve('enroll',a.name)).toMatchObject({send:true})
  await age()
  expect(await reserve('resend',a.name,1)).toEqual({error:'limited'})
  expect(await code('begin',a,randomUUID())).toBe('reserved')
  await set(owner)
  expect(await manage()).toMatchObject({reserved:3,inviteReserved:1})
  await set('root')
  await db.exec("update dayling_private.beta_messages set requested=requested-interval '61 seconds'")
  expect(await code('begin',a,randomUUID())).toBe('limited')
  await configure(1,120)
  expect(await reserve('enroll',b.name)).toEqual({error:'capacity'})
  expect((await manage()).members).toHaveLength(1)
  for(let i=0;i<5;i++){
   expect(await reserve('resend',a.name,1)).toMatchObject({send:true})
   await age()
  }
  expect(await reserve('resend',a.name,1)).toEqual({error:'cooldown'})
  expect(await manage()).toMatchObject({inviteReserved:6})
  await age(3600)
  for(let i=6;i<20;i++){
   expect(await reserve('resend',a.name,1)).toMatchObject({send:true})
   await age(3601)
  }
  expect(await manage()).toMatchObject({reserved:22,inviteReserved:20})
  expect(await reserve('resend',a.name,1)).toEqual({error:'limited'})
  await age(86400)
  expect(await reserve('resend',a.name,1)).toMatchObject({send:true})
  expect(await manage()).toMatchObject({inviteReserved:1})
 }finally{await db.close()}
},40000)
