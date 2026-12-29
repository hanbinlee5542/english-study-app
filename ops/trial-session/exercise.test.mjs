import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,realpathSync,rmSync} from 'node:fs'
import {dirname,basename} from 'node:path'
import {tmpdir} from 'node:os'
import {hash} from '../../scripts/beta-candidate.mjs'
import {snapshot,phase,pairReady,compare} from './snapshot.mjs'
import {journal} from './journal.mjs'
import {confirmInbox,confirmServices} from './receipts.mjs'
import {exerciseOnce,validateResult} from './exercise.mjs'
import {Stop} from './vault.mjs'
const t={environment:hash('environment'),api:'https://trialfixture.supabase.co'}
const old={app:'v1.1.0',id:hash('prior'),scope:'all'}
const current={app:'v1.2.0',id:hash('new'),scope:'all'}
const prior={release:old,localid:hash('first'),plan:{kind:'update',change:'routine'}}
const c={release:current,localid:hash('next'),verification:hash('test'),source:{previous:prior}}
c.folder='.local/editions/'+c.localid+'/results'
const time=()=>new Date().toISOString()
const input=()=>({
 project:'trialfixture',plan:'free',status:'ACTIVE_HEALTHY',
 edge:{slug:'dayling-code',version:1,status:'ACTIVE',updated_at:50,verify_jwt:true,ezbr_sha256:hash('edge')},
 providerRevision:'sender-v1',workerBudgetChecked:true,mailBudgetChecked:true,dictionaryF0BindingChecked:true,
 db:{at_time:time(),live:old.app,trial:current.app,live_pack:old.id,trial_pack:current.id,active:prior.localid,
  staged:c.localid,fallback:hash('previous'),initial:20,staged_review:hash('review'),
  other_docs:10,other_attempts:8,attempts:20,today:4,saved_sessions:8,active_sessions:3,
  filters:{grade:0,level:1,size:20,types:['spell'],manual:true,rate:1,repeats:1,topic:false,exact:false,
   media:false,automatic:null,autoAnswer:false,search:false},
  paused:false,blocked:false,daily_messages:120,hourly_per_person:6,max_friends:10,friends:1,operators:1,trial_seats:1,
  recent_people:3,db_bytes:200000,path_count:7,auth_paths:hash('auth'),active_trial:1,granted:'2026-01-01T13:00:00Z',
  generation:1,messages:2,failed:0,last_failure:null,last_request:time(),last_authenticated:time(),recent_confirmations:[]}
})
const stop=code=>e=>e instanceof Stop&&e.code===code
const data=()=>{
 const v=snapshot(input(),t)
 // Avoid wall-clock-dependent day boundary during the local simulator.
 v.db.at_time=new Date(new Date().setUTCHours(8,0,0,0)-86400000).toISOString()
 return v
}
const gates={check:200,production:403,admin:403,dictionary:true}
const after=v=>({...v,db:{...v.db,at_time:time(),attempts:22,today:6,saved_sessions:10}})
const memory=()=>{
 const entries=new Map()
 return {get:key=>structuredClone(entries.get(key)),set:(k,v)=>entries.set(k,structuredClone(v))}
}
const run=(v,r,fn)=>exerciseOnce(c,r,v,gates,fn,()=>{})
async function successful(step){
 step({name:'baseline',isolated:true,today:4})
 for(let slot=0;slot<27;slot++)step({name:'library-sample',grade:slot%7,slot,example:27+slot})
 step({name:'sampled',slots:55,ended:55,verified:55})
 for(const name of ['first-exercise','first-to-second','second-exercise','second-to-first'])step({name})
 return {edition:c.release.id,isolated:true,before:4,first:5,onB:5,second:6,onA:6,pending:0,restored:true,
  reopened:true,noExternalAnswer:true,mediaChecks:56}
}
test('blocking quotas, stale snapshots, unknown identities or schema cannot start a pair',()=>{
 for(const change of [
  i=>i.plan='paid',i=>i.project='wrongproject',i=>i.status='OFFLINE',i=>i.db.paused=true,i=>i.db.blocked=true,i=>i.db.operators=0,
  i=>i.db.active_trial=0,i=>i.db.trial_seats=2,i=>i.db.friends=11,i=>i.db.failed=1,i=>i.db.messages=120,
  i=>i.db.db_bytes=500000000,i=>i.db.at_time='2000-01-01T04:00:00Z',i=>i.db.email='unexpected',i=>i.db.filters.raw='unexpected',
  i=>i.db.path_count=6,i=>i.dictionaryF0BindingChecked=false,i=>i.workerBudgetChecked=false,i=>i.mailBudgetChecked=false]){
  const value=input()
  change(value)
  assert.throws(()=>snapshot(value,t),e=>e instanceof Stop)
 }
 const normal=snapshot(input(),t)
 for(const change of [i=>i.edge.version++,i=>i.edge.ezbr_sha256=hash('other'),i=>i.providerRevision='sender-new',
  i=>i.db.generation++,i=>i.db.granted=time(),i=>i.db.auth_paths=hash('other')]){
  const v=input()
  change(v)
  assert.notEqual(snapshot(v,t).route,normal.route)
 }
})
test('only accept original, staged, or published edition with correct rollback',()=>{
 const {db}=data()
 assert.equal(phase(c,db),'trial')
 const base={...db,trial:old.app,trial_pack:old.id,staged:null,initial:null}
 assert.equal(phase(c,base),'before')
 const live={...db,active:c.localid,live:current.app,live_pack:current.id,fallback:prior.localid,staged:null,initial:null}
 assert.equal(phase(c,live),'live')
 for(const d of [{...live,fallback:null},{...db,active:c.localid},{...db,staged:hash('other')},{...db,initial:22}]){
  assert.throws(()=>phase(c,d),stop('server-version'))
 }
})
test('preserve unfamiliar filters, last ten minutes of a day, or mismatched server count',()=>{
 const {db}=data()
 pairReady(db)
 assert.throws(()=>pairReady({...db,at_time:'2026-03-04T14:55:00Z'}),stop('midnight'))
 assert.throws(()=>pairReady({...db,filters:{...db.filters,topic:true}}),stop('preferences'))
 assert.throws(()=>pairReady({...db,attempts:21}),stop('reconcile'))
})
test('resume before first answer, never duplicate a successful pair',async()=>{
 const r=memory(),v=data()
 await assert.rejects(run(v,r,async()=>{throw Error('connection')}))
 const result=await run(v,r,successful)
 assert.equal(r.get('progress').stage,'complete')
 const repeated=await run(after(v),r,()=>assert.fail('duplicated'))
 assert.deepEqual(result,repeated)
 for(const change of [
  a=>a.result.isolated=false,a=>a.result.reopened=false,a=>a.result.pending=1,a=>a.result.onA--,a=>a.result.restored=false,
  a=>a.key=hash('wrong'),a=>a.gates.production=200,a=>a.stats.grades[0]--,a=>a.stats.verified--,a=>a.stats.sentB=2]){
  const item=structuredClone(result)
  change(item)
  assert.throws(()=>validateResult(c,item),stop('reconcile'))
 }
})
test('a crash from the first possible submission onwards blocks all duplicate writes',async()=>{
 for(const at of ['first-exercise','first-to-second','second-exercise','second-to-first']){
  const r=memory(),v=data()
  await assert.rejects(run(v,r,async step=>successful(event=>{step(event);if(event.name===at)throw Error('aborted')})))
  await assert.rejects(run(v,r,()=>assert.fail('resent')),stop('reconcile'))
  await assert.rejects(run(after(v),r,()=>assert.fail('resent')),stop('reconcile'))
 }
})
test('server reconciliation rejects lost attempts, changed filters, route, or session counts',async()=>{
 const r=memory(),v=data(),a=await run(v,r,successful)
 for(const change of [s=>s.db.attempts++,s=>s.db.saved_sessions--,s=>s.db.other_attempts--,
  s=>s.db.active_sessions++,s=>s.db.filters.grade=3,s=>s.db.today--,s=>s.db.friends++]){
  const changed=structuredClone(after(v))
  change(changed)
  assert.throws(()=>compare(v,changed,a.result),stop('reconcile'))
 }
 assert.throws(()=>compare(v,{...after(v),route:hash('other')},a.result),stop('route-changed'))
})
test('journal validates source, idempotent receipts and direct confirmation without mail fabrication',async()=>{
 const home=process.cwd()
 const temp=realpathSync(mkdtempSync(tmpdir()+'/dayling-proof-'))
 try{
  process.chdir(temp)
  mkdirSync(c.folder,{recursive:true})
  const v=data(), log=journal(c.folder,c.localid)
  await run(v,log,successful)
  const audit=after(v)
  confirmServices(c,log,audit,gates)
  confirmServices(c,log,audit,gates)
  const base=c.folder+'/external-mail'
  assert.throws(()=>readFileSync(base+'.txt'))
  assert.throws(()=>confirmInbox(c,log,audit),stop('mail-confirmation'))
  log.set('inbox',{started:v.db.last_request,finished:time(),pack:c.release.id,ownerSignIn:true})
  confirmInbox(c,log,audit)
  const mail=JSON.parse(readFileSync(base+'.json'))
  assert.ok(mail.authenticated&&mail.delivered)
  assert.equal(hash(readFileSync(base+'.txt')),mail.hash)
  assert.throws(()=>log.set('progress',{email:'example@invalid.test'}))
  assert.throws(()=>journal('../'+randomUUID(),c.localid))
  writeFileSync(c.folder+'/trial-session/progress.json','{}')
  assert.throws(()=>log.get('progress'),stop('journal'))
 }finally{
  process.chdir(home)
  assert.equal(dirname(temp),realpathSync(tmpdir()))
  assert.ok(basename(temp).startsWith('dayling-proof-'))
  rmSync(temp,{recursive:true})
 }
})
