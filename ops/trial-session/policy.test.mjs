import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {hash} from '../../scripts/beta-candidate.mjs'
import {gradeNames} from '../../scripts/beta-policy.ts'
import {Review,coverage,realChecks} from '../../scripts/beta-impact.ts'
import {suites,evaluate} from '../../scripts/beta-eligibility.ts'
import {verificationId} from '../../scripts/beta-verification.ts'
import {transitionStatement} from '../../scripts/beta-transition.ts'
import {migration} from '../verification/server.mjs'
import {makePlan,omissions} from '../verification/proof.mjs'
import {guarded} from './transition.mjs'
import {statement} from '../verification/update.mjs'
import {carried,lessonOnly,planMail,bindReceipt,sameMail,knownReceipt,direct} from './mail.mjs'

registerHooks({resolve(name,ctx,next){
 if(ctx.parentURL?.endsWith('/tests/betaFixture.ts')&&['../scripts/beta-policy','../scripts/beta-first'].includes(name))return next(name+'.ts',ctx)
 return next(name,ctx)
}})
const {betaFixture,firstRelease,allRelease}=await import('../../tests/betaFixture.ts')
const grades=gradeNames.map(name=>({name,total:1,complete:1,word:1,phrase:0,sentence:0,pending:0,changed:0,excluded:0,aliases:0,aliasOpen:0,issued:1}))
const digest={'entry.js':hash('entry'),'sw.js':hash('sw'),'index.html':hash('html')}
const first={localid:firstRelease.id,release:firstRelease,preview:false,environment:hash('environment'),audit:{scope:'all',grades},
 workerHashes:{'scripts/beta-worker.ts':hash('worker')},digests:digest}
const source={...first,localid:allRelease.id,release:allRelease,
 previous:{localid:first.localid,release:first.release,plan:{kind:'update',scope:'all',change:'routine'}}}
const proof=(c,k)=>({candidate:c.localid,at:'2026-01-01T11:00:00.000Z',hash:hash(k),passed:true})
const tag='external-mail'
const receipt={...proof(first,tag),delivered:true,authenticated:true}
const prior=coverage(first,{real:{[tag]:receipt},devices:{}}).history
const origin=prior.real[tag]
const audit={route:hash('service'),db:{recent_confirmations:['2026-01-01T10:59:40Z'],last_failure:null,granted:'2025-12-01T12:01:00Z'}}
const bound=bindReceipt(origin,audit)
const mailMatch=()=>origin
const build=areas=>({
 automatic:Object.fromEntries(suites.map(k=>[k,{...proof(source,k),tests:1}])),
 real:{...Object.fromEntries(realChecks.filter(k=>k!==tag).map(k=>[k,proof(source,k)])),
  'two-device-online':{...proof(source,'pair'),mode:'two-clients',isolated:true,firstToSecond:true,secondToFirst:true,serverMatched:true,pending:0}},
 devices:{},review:new Review(source,prior,areas)
})
const decide=e=>evaluate(source,e,source.previous.plan,{scope:'all',commit:first.release.commit})
test('allow known lesson inputs, refuse any auth, mail, database, SDK or unknown changes',()=>{
 for(const p of ['src/ui/Study.tsx','src/domain/grade.ts','content/lessons.json'])assert.ok(lessonOnly(p))
 for(const p of ['scripts/beta-worker.ts','supabase/migrations/abc.sql','supabase/functions/dayling-code/handler.ts',
  'src/storage/cloud.ts','src/beta/access.ts','src/beta/entry.tsx','src/ui/Cloud.tsx','src/new.ts','pnpm-lock.yaml'])assert.ok(!lessonOnly(p))
 const can=(s,code=true,config=()=>true)=>sameMail(first,s,()=>code,config)
 assert.ok(can(source))
 assert.ok(!can(source,false))
 assert.ok(!can(source,true,c=>c.localid))
 for(const change of [s=>s.preview=true,s=>s.environment=hash('other'),s=>s.previous.plan.kind='hotfix',
  s=>s.previous.plan.change='structural',s=>s.previous.localid=hash('mix'),s=>s.release.app='v2.0.0',
  s=>s.digests['entry.js']=hash('changed'),s=>s.digests['sw.js']=hash('changed'),
  s=>s.workerHashes['scripts/beta-worker.ts']=hash('different')]){
  const changed=structuredClone(source)
  change(changed)
  assert.ok(!can(changed))
 }
})
test('server route, current receipt, failure and generation evidence are all material',()=>{
 assert.ok(knownReceipt(origin,bound,audit))
 assert.ok(!knownReceipt(origin,{...bound,route:hash('v2')},audit))
 assert.ok(!knownReceipt({...origin,hash:hash('tampered')},bound,audit))
 assert.ok(!knownReceipt(origin,bound,{...audit,db:{last_failure:'2026-01-02T12:00:00Z'}}))
 assert.throws(()=>bindReceipt(origin,{...audit,db:{...audit.db,recent_confirmations:[]}}))
 assert.throws(()=>bindReceipt(origin,{...audit,db:{...audit.db,granted:'2026-01-02T11:00:00Z'}}))
 for(const bad of [null,{...receipt,passed:false},{...receipt,authenticated:false},{...receipt,delivered:false},{...receipt,mock:true},receipt]){
  assert.throws(()=>direct(source,{[tag]:bad}))
 }
 const actual=build(['auth'])
 actual.real[tag]={...receipt,candidate:source.localid}
 assert.equal(planMail(source,actual,audit,()=>{throw Error()}).mode,'received')
})
test('missing or invalid evidence blocks even if the historical mail receipt was valid',()=>{
 const must=planMail(source,build(['auth']),audit,mailMatch)
 assert.equal(must.mode,'required')
 assert.ok(!decide(must.evidence).ready)
 assert.ok(!decide(planMail(source,build(['hints']),audit,()=>null).evidence).ready)
 const facts=planMail(source,build(['all']),audit,mailMatch)
 assert.equal(facts.mode,'reused')
 assert.deepEqual(decide(facts.evidence).impact.services,[tag])
 assert.ok(!Object.hasOwn(facts.evidence.real,tag))
 for(const k of realChecks.filter(k=>k!==tag)){
  assert.ok(!decide({...facts.evidence,real:{...facts.evidence.real,[k]:undefined}}).ready)
 }
 for(const k of suites){
  assert.ok(!decide({...facts.evidence,automatic:{...facts.evidence.automatic,[k]:undefined}}).ready)
 }
})
test('temporary PostgreSQL validates inherited delivery with NEW two-client evidence, full and focused, then rollback',async()=>{
 const fixture=await betaFixture()
 const {db,owner,tester}=fixture
 const query=sql=>db.query(sql).then(r=>r.rows)
 try{
  await fixture.setRelease('beta',first.release)
  await db.exec(migration())
  await fixture.enter(owner)
  await fixture.enter(tester)
  await fixture.set('root')
  const plan=makePlan(first.localid,source.localid,verificationId(),['hints'],hash('fixture'))
  const results=plan.required.map(key=>({key,tests:2,listed:2,hash:hash(key)}))
  const record={complete:true,selected:{plan,results,excluded:omissions(plan,results)}}
  const [seat]=await query(`select granted_at::text as granted,generation,now()::text as at_time,
   (select count(*)::int from dayling_private.beta_people where kind='friend' and revoked_at is null) as friends
   from dayling_private.beta_people where kind='trial' and revoked_at is null`)
  const caps={...seat,attempts:0}
  for(const focused of [true,false]){
   await db.exec('begin')
   const {evidence}=planMail(source,build(focused?['hints']:['all']),audit,mailMatch)
   const step=name=>focused?statement(name,source,evidence,record):transitionStatement(name,source,evidence)
   assert.ok(decide(evidence).ready)
   assert.equal((await query(guarded(step('trial'),{...caps,generation:caps.generation+1}))).length,0)
   assert.equal((await query(guarded(step('trial'),{...caps,at_time:'2019-01-01T00:00:00Z'}))).length,0)
   assert.equal((await query(guarded(step('trial'),caps)))[0].action,'trial')
   assert.equal((await query(guarded(step('publish'),caps))).length,0)
   await fixture.set(tester)
   assert.ok((await fixture.exchange(tester,{'attempts/a':{n:1},'attempts/b':{n:2}})).accepted)
   await fixture.set('root')
   assert.equal((await query(guarded(step('publish'),caps))).length,0)
   assert.equal((await query(guarded(step('publish'),{...caps,attempts:2})))[0].action,'publish')
   const [{report}]=await query('select report from dayling_private.beta_settings')
   assert.equal(report.simulation.mode,focused?'focused':'full')
   assert.equal(report.simulation.sync,'two-clients')
   assert.deepEqual(report.impact.services,[tag])
   assert.deepEqual(report.devices,[])
   assert.equal((await query(transitionStatement('rollback',source)))[0].action,'rollback')
   assert.deepEqual((await query('select live from dayling_private.beta_settings'))[0].live,firstRelease)
   await db.exec('rollback')
  }
 }finally{await db.close()}
})
test('reuse is transitive only through an intact chain back to the observed delivery',()=>{
 const third={localid:hash('third'),previous:{localid:source.localid}}
 const old={old:first,reference:bound,proof:origin}
 const second={old:source,reference:bound,proof:null}
 const find=(b=second,a=old)=>carried(third,audit,n=>n===third?b:a)
 assert.deepEqual(find(),origin)
 assert.equal(find(null),null)
 assert.equal(find(second,null),null)
 assert.equal(find({...second,reference:null}),null)
 assert.equal(find({...second,reference:{...bound,route:hash('rotation')}}),null)
 assert.equal(find({...second,reference:{...bound,source:{...origin,hash:hash('edited')}}}),null)
 assert.equal(find(second,{...old,proof:{...origin,hash:hash('damaged')}}),null)
 assert.equal(find({...second,old:third}),null)
 assert.equal(find(second,{...old,proof:null}),null)
 assert.equal(find(second,{...old,old:source}),null)
})
