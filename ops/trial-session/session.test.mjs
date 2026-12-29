import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {authorize,check,live} from './session.mjs'
import {exclusive,vault,Stop} from './vault.mjs'

const bytes=()=>randomBytes(24).toString('hex')
const hash=()=>randomBytes(32).toString('hex')
const member=randomUUID(),session=randomUUID()
const t={api:'https://qa.invalid',key:'dummy',environment:hash(),release:{id:hash(),app:'v2.0.5',content:'sample',scope:'all',commit:'a'.repeat(40)}}
function fixture(opts={}){
 const calls=[]
 let db
 const store={save:v=>{db=v},remove:()=>{db=null},read:()=>db}
 const makeSession=(user=member,id=session)=>{
  const claims={sub:user,role:'authenticated',session_id:id,exp:Math.floor(Date.now()/1000)+3600}
  return {user:{id:user,email_confirmed_at:'2026-01-01'},access_token:['test',Buffer.from(JSON.stringify(claims)).toString('base64url'),'test'].join('.'),refresh_token:bytes()}
 }
 const auth={
  getUser:async()=>{calls.push('getUser');return {data:{user:{id:opts.user??member,email_confirmed_at:'2026-01-01'}}}},
  refreshSession:async ({refresh_token:value})=>{
   calls.push('refresh')
   if(value!==db?.refresh)throw new Error()
   return opts.expired?{error:{status:400}}:opts.transient?{error:{status:503}}:{data:{session:makeSession(opts.owner,opts.session)}}
  }
 }
 const network=async(url,req)=>{
  calls.push(url)
  if(req.redirect!=='error'||!req.signal)throw Error()
  if(url===check+'/api/access')return Response.json({allowed:true,admin:opts.admin??false,user:member,session:opts.reconnectSession??session,channel:'check',
   now:Date.now(),release:opts.edition?{...t.release,id:hash()}:t.release,dictionary:true},{status:opts.status??200})
  if(url===live+'/api/access')return new Response(null,{status:opts.production??403})
  if(url===t.api+'/rest/v1/rpc/dayling_invites'&&req.method==='POST'&&req.body==='{"op":"list"}')return Response.json({code:opts.adminCode??'42501'},{status:opts.invites??403})
  throw Error()
 }
 const run=(first=false,renew=false)=>authorize(t,store,first?makeSession(opts.reconnectUser,opts.reconnectSession):null,async(_,gates)=>{calls.push('exercise');return gates},{auth,network,renew})
 const seed=()=>store.save({version:1,environment:t.environment,owner:member,session,refresh:bytes()})
 return {store,run,calls,seed}
}
const fails=code=>e=>e instanceof Stop&&e.code===code
test('connect and two later cold starts each revalidate both denials, never persist a browser or access grant',async()=>{
 const {run,calls,store}=fixture()
 await assert.rejects(run(),fails('reauthentication'))
 assert.deepEqual(calls,[])
 const initial=await run(true)
 assert.deepEqual(initial,{check:200,production:403,admin:403,dictionary:true})
 assert.deepEqual(Object.keys(store.read()).sort(),['environment','owner','refresh','session','version'])
 const first=store.read()
 await assert.rejects(run(true),fails('already-connected'))
 for(let i=0;i<2;i++){
  const old=store.read()
  await run()
  assert.ok(store.read().refresh!==old.refresh&&store.read().refresh!==first.refresh)
 }
 assert.equal(calls.filter(n=>n==='refresh').length,2)
 for(const n of ['getUser',check+'/api/access',live+'/api/access',t.api+'/rest/v1/rpc/dayling_invites','exercise'])assert.equal(calls.filter(v=>v===n).length,3)
})
for(const [title,opt,problem,clear] of [
 ['expired refresh',{expired:true},'reauthentication',true],['revoked seat',{status:403},'revoked',true],
 ['denied authentication',{status:401},'reauthentication',true],['mismatched user',{user:randomUUID()},'identity',true],
 ['swapped account',{owner:randomUUID()},'identity',true],['changed session',{session:randomUUID()},'identity',true],
 ['changed edition',{edition:true},'edition',false],['admin mistakenly has access',{admin:true},'permission',true],
 ['production allowed',{production:200},'production-gate',true],['admin allowed',{invites:200},'admin-gate',true],
 ['other admin error',{adminCode:'arbitrary'},'admin-gate',true],['temporary API failure',{status:503},'network',false],
 ['temporary admin failure',{invites:429},'network',false],['temporary production denial unavailable',{production:502},'network',false],
 ['temporary auth failure',{transient:true},'network',false]
])test(title+' cannot run a study or publish',async()=>{
 const {run,calls,store,seed}=fixture(opt)
 seed()
 await assert.rejects(run(),fails(problem))
 assert.ok(!calls.includes('exercise'))
 assert.equal(!store.read(),clear)
})
test('cannot enroll any production account or a trial user in a different environment',async()=>{
 const f=fixture({status:403})
 await assert.rejects(f.run(true),fails('revoked'))
 assert.ok(!f.store.read())
 f.seed()
 f.store.read().environment=hash()
 f.calls.length=0
 await assert.rejects(f.run(),fails('reauthentication'))
 assert.equal(f.calls.length,0)
})
test('only one process may hold the rotation lock, which is released after errors',async()=>{
 const key=hash()
 await exclusive(key,async()=>assert.rejects(exclusive(key,async()=>{}),fails('in-use')))
 await assert.rejects(exclusive(key,async()=>{throw Error('stopped')}),/stopped/)
 await exclusive(key,async()=>{})
})
test('Windows only, isolated randomized DPAPI self-test across processes with no plaintext on disk',{skip:process.platform!=='win32'},()=>{
 const key=hash(), v=vault(key,'selftest')
 const read=()=>readFileSync(join(process.env.LOCALAPPDATA,'Dayling-QA-selftest-v1',key+'.bin'))
 try{
  assert.equal(v.read(),null)
  const secret=bytes()
  v.save({value:secret})
  assert.ok(!read().includes(Buffer.from(secret)))
  const script="import {vault} from '"+new URL('./vault.mjs',import.meta.url).href+"';const v=vault('"+key+"','selftest');if(v.read()?.value?.length!==48)process.exit(1);v.save({rotated:true})"
  const r=spawnSync(process.execPath,['--input-type=module','-e',script],{stdio:'pipe',windowsHide:true,timeout:30000})
  assert.equal(r.status,0);assert.equal(r.stdout.length,0);assert.equal(r.stderr.length,0)
  assert.deepEqual(v.read(),{rotated:true})
 }finally{v.remove()}
 assert.equal(v.exists(),false)
})

test('an explicit mail retest can only replace the stored grant for the same verified QA identity',async()=>{
 for(const opts of [{reconnectUser:randomUUID()},{status:403},{production:200},{invites:200},{status:503}]){
  const {seed,run,store,calls}=fixture(opts)
  seed()
  const before=store.read()
  await assert.rejects(run(true,true),e=>e instanceof Stop)
  assert.ok(before===store.read()&&!calls.includes('exercise'))
 }
 const id=randomUUID()
 const {seed,run,store}=fixture({reconnectSession:id})
 seed()
 await run(true,true)
 assert.ok(store.read().session===id)
})
