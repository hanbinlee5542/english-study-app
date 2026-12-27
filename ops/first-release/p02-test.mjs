// Both modes use only a disposable database and invented accounts. With
// --assembled, exercise the exact generated SQL locally before applying it.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {prior,source,keys,planFor} from './p02-proof.mjs'
import {trialReport,migration,stage} from './p02-server.mjs'
import {makePlan,omissions,review} from '../verification/proof.mjs'
import {digest} from '../verification/scope.mjs'
import {candidate,receipts} from '../../scripts/beta-candidate.mjs'
import {Review} from '../../scripts/beta-impact.ts'
import {realChecks} from '../../scripts/beta-eligibility.ts'
import {releaseReport} from '../../scripts/beta-first.ts'
import {gradeNames} from '../../scripts/beta-policy.ts'
registerHooks({resolve(name,context,next){
 if(context.parentURL?.endsWith('/tests/betaFixture.ts')&&['../scripts/beta-policy','../scripts/beta-first'].includes(name))
  return next(name+'.ts',context)
 return next(name,context)
}})
const {betaFixture}=await import('../../tests/betaFixture.ts')
const grades=gradeNames.map(name=>({name,total:1,complete:1,word:1,phrase:0,sentence:0,
 pending:0,changed:0,excluded:0,aliases:0,aliasOpen:0,issued:1}))
const before={preview:false,release:prior,localid:source,environment:digest('test'),audit:{grades}}
const target={...before,localid:digest('p02'),release:{...prior,commit:'2'.repeat(40),id:digest('pack')},
 priorTrial:{localid:source,release:prior}}
const fixture={source:target,localid:target.localid,verification:digest('verification')}
const plan=makePlan(source,target.localid,fixture.verification,['p02-trial'],digest('changes'),digest('tools'))
const evidence={
 automatic:{},devices:{},review:new Review(target,{edition:before,devices:{},real:{}},['hints']),
 real:Object.fromEntries(['check-https','beta-https'].map(k=>[k,{candidate:target.localid,
  passed:true,at:'2026-01-01T00:00:00.000Z',hash:digest(k)}]))
}
const results=keys.map(key=>({key,tests:1,listed:1,hash:digest(key)}))
const audit={complete:true,selected:{plan,results,excluded:omissions(plan,results)}}
const build=(ev=evidence,check=audit)=>trialReport(fixture,ev,plan,check)
for(const key of keys){
 const check=structuredClone(audit)
 check.selected.results=check.selected.results.filter(r=>r.key!==key)
 assert.throws(()=>build(evidence,check))
}
for(const site of ['check-https','beta-https'])assert.throws(()=>build({...evidence,real:{[site]:evidence.real[site]}}))
assert.throws(()=>build(evidence,{...audit,complete:false}))
assert.throws(()=>build(evidence,{...audit,selected:{...audit.selected,excluded:[]}}))
const assembled=process.argv[2]==='--assembled'
let report=build()
if(assembled){
 const c=candidate(),selected=planFor(c)
 report=trialReport(c,receipts(c).evidence,selected,review(c.folder,selected))
}else{
 // Replay the original trial-only migration with its historical *pending*
 // checklist. Never manufacture or translate an observed phone result.
 const original=['signIn','study','listening','retryMic','deniedMic','typedFallback','resume','offline','hints','silentMedia']
 for(const name of ['iphone-browser','iphone-installed']){
  const row=report.impact.devices[name]
  assert.deepEqual([row.current,row.reused],[[],[]])
  row.missing=[...original]
 }
}
const old=releaseReport(before,{rows:report.grades,automatic:[],external:[],hardware:[]})
assert.deepEqual(old.services,realChecks)
assert.deepEqual(report.automatic,[])
const t=await betaFixture()
const {db,tester,owner}=t
const q=(query,params)=>db.query(query,params).then(x=>x.rows)
const settings=async()=>(await q('select trial,live,report from dayling_private.beta_settings'))[0]
const ready=()=>t.value('(select dayling_private.dayling_release_ready(trial,report,true) from dayling_private.beta_settings)')
let rejected=0
try{
 await t.enter(owner)
 await t.enter(tester)
 await t.set('root')
 await db.exec(readFileSync(new URL('./supabase/migrations/20261226064645_dayling_galaxy_hint_decision.sql',import.meta.url),'utf8'))
 await q('update dayling_private.beta_settings set trial=$1::jsonb,report=$2::jsonb',[prior,old])
 await t.set(tester)
 const record={'attempts/before':{answer:'jump',ok:true}}
 const saved=await t.exchange(tester,record)
 assert.ok(saved.accepted)
 await t.set('root')
 const unchanged=await settings()
 const denied=async sql=>{
  await assert.rejects(q(sql),e=>e.code==='23514')
  rejected++
 }
 await denied(stage(report))
 await db.exec(migration(report))
 const wrong=[
  r=>r.release.id=digest('other'),r=>r.release.commit='4'.repeat(40),r=>r.candidateId=digest('other-id'),
  r=>r.grades[0].complete=0,r=>r.grades.pop(),r=>r.services.pop(),r=>r.blocks=[],
  r=>r.selection.plan.base=digest('other base'),r=>r.selection.plan.verification=digest('other plan'),
  r=>r.selection.plan.required.pop(),r=>r.selection.excluded.pop(),r=>r.impact.areas=['study'],
  r=>r.devices.push('iphone-browser'),r=>r.impact.devices['android-browser'].ownerWaived=['hints'],
  r=>r.selection.results[0].tests++,r=>r.selection.results[0].hash=digest('unverified'),
  r=>r.automatic.push('unit'),...keys.map((_,i)=>r=>r.selection.results.splice(i,1))
 ]
 for(const change of wrong){
  const copy=structuredClone(report)
  change(copy)
  await denied(stage(copy))
 }
 assert.deepEqual(await settings(),unchanged)
 await q("update dayling_private.beta_settings set report=report||'{\"quotaBlocked\":true}'::jsonb")
 assert.equal((await q(stage(report))).length,0)
 await q("update dayling_private.beta_settings set report=report-'quotaBlocked'")
 await t.set(tester)
 await assert.rejects(q(stage(report)),e=>e.code==='42501')
 await t.set('root')
 assert.equal((await q(stage(report)))[0].action,'trial')
 assert.equal((await q(stage(report))).length,0)
 const after=await settings()
 assert.equal(after.live,null)
 assert.deepEqual(after.trial,report.release)
 assert.deepEqual(after.report,{...report,beforeAttempts:1})
 assert.equal(await ready(),false)
 await denied('update dayling_private.beta_settings set live=trial')
 await denied('update dayling_private.beta_settings set live=trial,report='+
  "'"+JSON.stringify({...old,release:report.release,candidateId:report.candidateId,packageId:report.packageId})+"'::jsonb")
 await t.set(tester)
 const allowed=await t.access(tester)
 assert.equal(allowed.allowed,true)
 assert.deepEqual(allowed.release,report.release)
 const restored=await t.exchange(tester)
 assert.deepEqual(restored.documents['attempts/before'],record['attempts/before'])
 assert.ok((await t.exchange(tester,{'attempts/after':{ok:true}},restored.revision)).accepted)
 await t.set(owner)
 assert.equal((await t.access(owner)).release,null)
 await t.set('root')
 assert.deepEqual(await settings(),after)
 console.log(JSON.stringify({isolated:true,assembled,required:keys.length,rejected,
  quotaBlocked:true,nonOperatorDenied:true,oldSessionsPreserved:true,oldRecordAndNewWrite:true,trialOnly:true,canPublish:false,remoteRequests:0}))
}finally{await db.close()}
