// Disposable database, fictitious accounts and in-memory device fixtures.
// No connector or access to private device result files.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {acceptedBuild as ids,acceptance,decisionStatement,voiceBuild as voice} from './decision.mjs'
import {gradeNames,firstPlan} from '../../scripts/beta-policy.ts'
import {releaseReport} from '../../scripts/beta-first.ts'
import {phoneCheckSQL,iphoneVoiceSQL} from '../../scripts/beta-verification.ts'
import {suites,phones,realChecks,evaluate} from '../../scripts/beta-eligibility.ts'
import {coverage,casesFor,Review} from '../../scripts/beta-impact.ts'
registerHooks({resolve(name,context,next){
 if(context.parentURL?.endsWith('/tests/betaFixture.ts')&&['../scripts/beta-policy','../scripts/beta-first'].includes(name))
  return next(name+'.ts',context)
 return next(name,context)
}})
const {betaFixture,firstRelease}=await import('../../tests/betaFixture.ts')
const input=readFileSync(new URL('./supabase/migrations/20261226064645_dayling_galaxy_hint_decision.sql',import.meta.url),'utf8')
const release={"id":"c9dbb4d62a63df0008d2ab58f0bee86fe765d9b9e6960b9b5db987eb5363dc2b","app":"v1.0.0","scope":"all","commit":"0af98ca04771265f76553f822a63f3b077ef5b74","content":"2026.12.26.305"}
const grades=gradeNames.map(name=>({name,total:1,complete:1,word:1,phrase:0,sentence:0,pending:0,changed:0,excluded:0,aliases:0,aliasOpen:0,issued:1}))
const a={preview:false,localid:ids.base,environment:'2'.repeat(64),release:firstRelease,audit:{scope:'all',grades}}
const source={...a,localid:ids.candidate,release,priorTrial:{localid:a.localid,release:a.release}}
const c={source,verification:ids.verification}
const android=phones.filter(k=>k.startsWith('android')),apple=phones.filter(k=>k.startsWith('iphone'))
const map=(names,f)=>Object.fromEntries(names.map(k=>[k,f(k)]))
const stamp=id=>({candidate:id,hash:'5'.repeat(64),passed:true,at:'2026-01-20T01:02:03.000Z'})
const device=(id,name)=>({
 ...stamp(id),installed:name.endsWith('installed'),model:android.includes(name)?'Galaxy S24+':'Fixture',
 os:android.includes(name)?'Android 17':'Fixture',browser:android.includes(name)?'Chrome':'Safari',
 ...map(casesFor(name).filter(k=>k!=='hints'),()=>true)
})
const fixture=()=>{
 const earlier=coverage(a,{devices:map(android,k=>device(a.localid,k)),real:{}})
 return {plan:firstPlan,live:null,evidence:{
  automatic:map(suites,()=>({...stamp(ids.candidate),tests:1})),devices:{},
  real:map(realChecks,()=>({...stamp(ids.candidate),authenticated:true,delivered:true,pcToPhone:true,phoneToPc:true})),
  review:new Review(source,earlier.history,['hints'])}}
}
const data=fixture()
const original=evaluate(source,data.evidence,data.plan,null)
assert.deepEqual(original.hardware,phones)
const decision=acceptance(c,data)
assert.deepEqual(decision.hardware,apple)
assert.deepEqual(data.evidence.devices,{})
assert.equal(decision.ready,false)
assert.throws(()=>decisionStatement('publish',c,data))
for(const name of android){
 assert.deepEqual(decision.impact.devices[name].ownerWaived,['hints'])
 assert.equal(decision.impact.devices[name].reused.length,8)
 assert.deepEqual(decision.impact.devices[name].current,[])
 for(const stale of [null,{...device(ids.candidate,name),passed:false},device(ids.candidate,name)]){
  const bad=fixture()
  bad.evidence.devices[name]=stale
  assert.ok(acceptance(c,bad).hardware.includes(name))
 }
 for(const key of decision.impact.devices[name].reused){
  const bad=fixture()
  delete bad.evidence.review.history.devices[name].items[key]
  assert.ok(acceptance(c,bad).hardware.includes(name))
 }
}
assert.deepEqual(acceptance({...c,verification:'f'.repeat(64)},data).hardware,phones)
const wrong=fixture()
wrong.evidence.review.history.devices[android[0]].os='Android 18'
assert.ok(acceptance(c,wrong).hardware.includes(android[0]))
const two=fixture()
two.evidence.devices=map(apple,key=>({...device(ids.candidate,key),hints:{stable:true,tip:true,hidden:true,ungraded:true}}))
assert.equal(acceptance(c,two).ready,true)
for(const name of apple){
 for(const key of casesFor(name)){
  const bad=fixture()
  bad.evidence.devices=structuredClone(two.evidence.devices)
  delete bad.evidence.devices[name][key]
  assert.throws(()=>decisionStatement('publish',c,bad))
 }
}
const dbTest=await betaFixture()
const {db,owner,tester}=dbTest
const q=text=>db.query(text).then(r=>r.rows)
const ready=(r,opening=true)=>dbTest.value('dayling_private.dayling_release_ready($1::jsonb,$2::jsonb,$3::boolean)',[JSON.stringify(r.release),JSON.stringify(r),opening])
const state=()=>q('select live,trial,report from dayling_private.beta_settings').then(rows=>rows[0])
const old=releaseReport(source,original),pending=releaseReport(source,decision),labelled=releaseReport(source,acceptance(c,two))
let rejected=0

// Separate, synthetic first-release fixture. No fixture is persisted to
// the device receipt directory or submitted to the remote service.
async function checkVoiceDecision(){
 const name='iphone-installed',base={...a,localid:voice.base}
 const edition={...source,localid:voice.candidate,release:voice.release,
  priorTrial:{localid:base.localid,release:base.release}}
 const current={source:edition,verification:voice.verification}
 const appleModel={model:'iPhone 15 Plus',os:'iOS 27.2.1',browser:'Safari',installed:true}
 const voiceFixture=()=>{
  const earlier=coverage(base,{
   devices:{'iphone-browser':device(voice.base,'iphone-browser'),
    [name]:{...stamp(voice.base),...appleModel,study:true,listening:true,resume:true,typedFallback:true,
      hints:{stable:true,tip:true,hidden:true,ungraded:true}}},
   real:{'external-mail':{...stamp(voice.base),authenticated:true,delivered:true},
    'two-device-online':{...stamp(voice.base),pcToPhone:true,phoneToPc:true}}})
  // Those eight checks were carried from the first Android observation.
  Object.assign(earlier.history.devices,fixture().evidence.review.history.devices)
  return {plan:firstPlan,live:null,evidence:{
   automatic:map(suites,()=>({...stamp(voice.candidate),tests:1})),
   real:map(realChecks.filter(k=>!earlier.history.real[k]),()=>stamp(voice.candidate)),
   devices:{[name]:{...stamp(voice.candidate),...appleModel,hash:voice.receipt,signIn:true,silentMedia:true,
    retryMic:false,issue:'aborted-after-permission',excludedManual:['deniedMic']}},
   review:new Review(edition,earlier.history,['iphoneVoice'])}}
 }
 const data=voiceFixture(),before=structuredClone(data.evidence.devices)
 const raw=evaluate(edition,data.evidence,firstPlan,null)
 assert.equal(raw.ready,false)
 const status=acceptance(current,data)
 assert.equal(status.ready,true)
 assert.deepEqual(data.evidence.devices,before)
 assert.deepEqual(status.impact.devices[name].acceptedFailure,['retryMic'])
 assert.deepEqual(status.impact.devices[name].manualExcluded,['deniedMic'])
 assert.deepEqual(evaluate(edition,data.evidence,firstPlan,null),raw)
 const final=releaseReport(edition,status)
 assert.equal(await ready(final),false)
 await db.exec(readFileSync(new URL('./supabase/migrations/20261227071614_dayling_v1_device_decision.sql',import.meta.url),'utf8'))
 assert.equal(await ready(final),true)
 for(const change of [
  x=>delete x.devices[name].retryMic,x=>x.devices[name].deniedMic=false,
  x=>x.devices[name].silentMedia=false,x=>x.devices[name].hash='d'.repeat(64),
  x=>x.devices[name].excludedManual=[],x=>x.devices[name].issue='unknown',
  x=>x.devices['android-browser']=null,x=>delete x.review.history.devices[name].items.study,
  x=>delete x.real.operator,x=>x.real['external-mail']={...stamp(voice.candidate),authenticated:true,delivered:true},
  ...suites.map(k=>x=>delete x.automatic[k])
 ]){
  const bad=voiceFixture();change(bad.evidence)
  assert.equal(acceptance(current,bad).ready,false,String(change))
  assert.throws(()=>decisionStatement('publish',current,bad))
 }
 for(const change of [
  x=>x.candidateId='a'.repeat(64),x=>x.release.commit='a'.repeat(40),
  x=>x.impact.devices[name].acceptedFailure=['deniedMic'],x=>delete x.impact.devices[name].manualExcluded,
  x=>x.impact.devices[name].current.push('retryMic'),x=>x.impact.devices['iphone-browser'].manualExcluded=[],
  x=>x.impact.devices['android-installed'].ownerWaived=['study'],x=>x.impact.services.pop(),
  x=>x.services.pop(),x=>x.blocks.push('hold'),...suites.map(k=>x=>x.automatic=x.automatic.filter(t=>t!==k))
 ]){
  const other=structuredClone(final);change(other)
  assert.equal(await ready(other),false,String(change));rejected++
 }
}
try{
 await dbTest.enter(owner)
 await dbTest.enter(tester)
 await dbTest.set('root')
 await db.query('update dayling_private.beta_settings set trial=$1::jsonb,report=$2::jsonb',[JSON.stringify(release),JSON.stringify({...old,beforeAttempts:0})])
 // The archived decision alone cannot authorize the new iPhone checklist.
 await db.exec(input)
 assert.equal(await ready(labelled),false)
 await db.exec(readFileSync(phoneCheckSQL,'utf8'))
 await db.exec(readFileSync(iphoneVoiceSQL,'utf8'))
 assert.equal(await ready(old,false),true)
 assert.equal(await ready(pending,false),true)
 assert.equal(await ready(pending),false)
 assert.equal(await ready(labelled),true)
 await checkVoiceDecision()
 assert.equal(await ready(labelled),true)
 for(const change of [
  x=>x.candidateId='c'.repeat(64),x=>x.release.commit='c'.repeat(40),
  x=>x.impact.from='d'.repeat(64),x=>x.impact.areas=[],
  x=>x.release.app=x.candidate='v1.0.1',x=>x.services.pop(),x=>x.grades.pop(),
  x=>x.impact.devices['iphone-browser'].ownerWaived=['hints'],
  x=>x.impact.devices['iphone-installed'].ownerWaived=['silentMedia'],
  x=>x.blocks.push('pending'),
  ...suites.map(s=>x=>x.automatic=x.automatic.filter(k=>k!==s)),
  ...android.flatMap(n=>[
   x=>x.impact.devices[n].ownerWaived.push('retryMic'),x=>x.impact.devices[n].current=['hints'],
   x=>x.impact.devices[n].missing=['hints'],x=>delete x.impact.devices[n].ownerWaived,
   x=>x.impact.devices[n].reused.pop()
  ]),
  ...apple.flatMap(n=>casesFor(n).map(k=>x=>{
   const row=x.impact.devices[n]
   row.current=row.current.filter(t=>t!==k)
   row.ownerWaived=[k]
  }))
 ]){
  const r=structuredClone(labelled)
  change(r)
  assert.equal(await ready(r),false,String(change));rejected++
 }
 const refresh=decisionStatement('refresh',c,data)
 assert.equal((await q(refresh))[0].action,'trial')
 assert.equal((await q(refresh)).length,0)
 assert.deepEqual((await state()).report,{...pending,beforeAttempts:0})
 assert.equal((await state()).live,null)
 const publish=decisionStatement('publish',c,two)
 assert.equal((await q(publish)).length,0)
 await assert.rejects(q('update dayling_private.beta_settings set live=trial'),/incomplete evidence/)
 assert.equal((await q(decisionStatement('refresh',c,two)))[0].action,'trial')
 assert.equal((await q(publish)).length,0)
 await dbTest.set(tester)
 assert.ok((await dbTest.exchange(tester,{'attempts/fixture':{ok:true}})).accepted)
 await dbTest.set('root')
 assert.equal((await q(publish))[0].action,'publish')
 assert.equal((await q(publish)).length,0)
 assert.equal((await q(refresh)).length,0)
 assert.deepEqual((await state()).live,release)
 console.log(JSON.stringify({rejected,appleOmissions:apple.reduce((n,k)=>n+casesFor(k).length,0),priorOmissions:16,rawUnchanged:true,
  blockedUntilApple:true,isolatedOpening:true,realDevices:0,remoteRequests:0}))
}finally{await db.close()}
