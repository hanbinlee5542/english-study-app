// Offline fixtures here mean a disposable database. No actual account,
// browser network preference, email or remote service is used.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {existsSync,mkdtempSync,mkdirSync,writeFileSync,rmSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'
import {groupTracks} from '../../scripts/voice-pack.mjs'
import {classify,decide,digest,weeklyKey,entryCacheHash,publicChanges} from './scope.mjs'
import {profiles,jobs,inventory,parseReport,required} from './jobs.mjs'
import {makePlan,verdict,materialDelta} from './proof.mjs'
import {migration} from './server.mjs'
import {statement,focusedReport} from './update.mjs'
import {gradeNames} from '../../scripts/beta-policy.ts'
import {phones,realChecks,casesFor,Review,coverage} from '../../scripts/beta-impact.ts'
import {suites,evaluate} from '../../scripts/beta-eligibility.ts'
import {releaseReport} from '../../scripts/beta-first.ts'
import {verificationId} from '../../scripts/beta-verification.ts'
import {transitionStatement} from '../../scripts/beta-transition.ts'
registerHooks({resolve(name,ctx,next){
 if(ctx.parentURL?.endsWith('/tests/betaFixture.ts')&&['../scripts/beta-policy','../scripts/beta-first'].includes(name))return next(name+'.ts',ctx)
 return next(name,ctx)
}})
const {firstRelease,allRelease,betaFixture}=await import('../../tests/betaFixture.ts')
const label=classify('src/beta/entry.tsx','<span>로그인</span>','<span>로그인하기</span>')
const behavior=classify('src/beta/entry.tsx','<button onClick={check}>로그인</button>','<button onClick={reset}>로그인</button>')
const hint=classify('src/styles/study.css','.hint-box {width:auto}', '.hint-box {width:100%}')
const styling=classify('src/styles/study.css','.study {color:red}', '.study {color:black}')
assert.deepEqual(label.areas,['login'])
assert.equal(behavior.kind,'full')
assert.deepEqual(hint.areas,['hints'])
assert.deepEqual(styling.areas,['study','hints','speech'])
assert.equal(decide({first:true,entries:[hint]}).mode,'full')
assert.equal(decide({first:true,covered:true,entries:[hint]}).mode,'covered')
assert.equal(decide({entries:[hint,label,behavior]}).mode,'full')
assert.deepEqual(classify('tests/hints.test.ts').areas,['hints'])
assert.throws(()=>required(['not-a-screen']))
assert.equal(classify('src/beta/entry.tsx','<input type="email"/>','<input type="text"/>').kind,'full')
assert.equal(classify('src/beta/entry.tsx','<input placeholder="메일"/>','<input placeholder="이메일"/>').kind,'화면 문구')
const entry='src/beta/entry.tsx',intro="<h1>{sent?'받은 메일':'로그인'}</h1>"
const textEdit={path:entry,...classify(entry,intro,intro.replace('로그인','시작해요'))}
assert.equal(textEdit.kind,'화면 문구')
assert.equal(classify(entry,intro,intro.replace('sent','verified')).kind,'full')
assert.equal(classify(entry,'<h1>{login("a")}</h1>','<h1>{login("b")}</h1>').kind,'full')
const surface=x=>{const files={'entry.js':digest(x)};return {...files,'sw.js':entryCacheHash(files)}}
const checkEntry=next=>decide({entries:[textEdit,...publicChanges(surface('A'),next,[textEdit])]})
assert.equal(checkEntry(surface('B')).mode,'focused')
assert.equal(checkEntry({...surface('B'),'sw.js':digest('custom')}).mode,'full')
assert.equal(checkEntry({...surface('B'),'index.html':digest('another')}).mode,'full')
assert.equal(classify('src/domain/hints.ts','return data','return persist(data)').kind,'full')
assert.equal(classify('public/data/lessons.json').kind,'학습 자료')
assert.equal(classify('src/ui/Learn.tsx','<div/>','function f(){saveRecord(1)}').kind,'full')
assert.ok(required(['hints','study']).length<required(['hints']).length+required(['study']).length)
assert.equal(classify('content/validation/0-topics.txt').kind,'학습 자료')
assert.deepEqual(classify('src/media/lines.ts').areas,['audio'])
assert.equal(classify('package.json','{"version":"1.0.0"}','{"version":"1.0.1","dependencies":{"d":"1"}}').kind,'full')
assert.deepEqual(decide({entries:[hint,label,hint]}).areas,['hints','login'])
assert.equal(decide({entries:[hint],weekly:true}).mode,'full')
assert.equal(decide({entries:[hint],weekly:true,weeklyDone:true}).mode,'focused')
assert.equal(decide({entries:[hint],major:true}).mode,'full')
assert.equal(decide({entries:[hint],reason:'security'}).mode,'full')
assert.equal(decide({entries:[classify('README.md')],weekly:true}).mode,'docs')
assert.equal(weeklyKey('2026-12-27T14:59:59Z'),'2026-12-21')
assert.equal(weeklyKey('2026-12-27T15:00:00Z'),'2026-12-28')
assert.deepEqual(materialDelta({items:[{id:'b'},{id:'c'}]},{items:[{id:'b',en:'test'},{id:'a'}]}).items,['a','b','c'])
// Reordering the same clips and references must not change their identities.
const exam=(items,entry)=>({items,readings:[['usage\n뜻\n',[[entry,'open',null,null,null]]]],
 grammar:[],scenes:{},notes:[],audio:{count:3,uses:[]}})
const part={id:'word',en:'open',level:1},use={id:'usage',en:'opened',level:3}
const before=exam([part,use],0),after=exam([use,part],1)
assert.deepEqual(materialDelta(before,after).items,[])
const changed=materialDelta(before,exam([use,{...part,exampleKo:'열어요.'}],1))
assert.deepEqual(changed.items,['word'])
assert.deepEqual(changed.linked,['usage'])
assert.throws(()=>materialDelta(before,exam([part,use],9)),/연결된 뜻/)
const scratch=mkdtempSync(join(tmpdir(),'dayling-scope-'))
try{
 const file=(id,order)=>{
  const bytes=groupTracks(order.map(n=>Buffer.from([255,240,0,n])))
  const key='restricted/'+id+'/0.bin'
  mkdirSync(join(scratch,'assets','restricted',id),{recursive:true})
  writeFileSync(join(scratch,'assets',key),bytes)
  return {folder:scratch,edition:{release:{id},digests:{[key]:digest(bytes)}}}
 }
 const archives={changed:true,before:file('before',[1,2,3]),after:file('after',[1,3,2])}
 assert.deepEqual(materialDelta(before,after,archives).audio,[])
 const replacement=materialDelta(before,after,{...archives,after:file('voice',[1,3,4])})
 assert.deepEqual(replacement.audio,['en:open'])
 assert.deepEqual(replacement.items,['word'])
 assert.deepEqual(replacement.linked,['usage'])
}finally{
 const target=realpathSync(scratch)
 assert.equal(dirname(target),realpathSync(tmpdir()))
 assert.equal(basename(target),basename(scratch))
 assert.ok(basename(target).startsWith('dayling-scope-'))
 rmSync(target,{recursive:true})
}
for(const name of ['src/storage/cloud.ts','src/domain/progress.ts','supabase/functions/dayling-code/handler.ts','src/unknown.ts','src/voice.ts']){
 assert.equal(classify(name).kind,'full',name)
}
for(const j of Object.values(jobs)){
 for(const name of j.files??['tests/'+j.file])assert.ok(existsSync(name),name)
 assert.equal(parseReport(j,{}),0)
}
const testFile='tests/hints.test.ts'
const expected=inventory(jobs.tips,['one','two'].map(name=>({name,file:testFile})),true)
const subset=names=>({success:true,numTotalTests:names.length,numPassedTests:names.length,numFailedTestSuites:0,
 testResults:[{name:'/'+testFile,assertionResults:names.map(fullName=>({status:'passed',fullName}))}]})
assert.equal(parseReport(jobs.tips,subset(['one','two']),expected),2)
assert.equal(parseReport(jobs.tips,subset(['two']),expected),0)
assert.equal(parseReport(jobs.tips,subset(['one','one']),expected),0)
const grades=gradeNames.map(name=>({name,total:1,complete:1,word:1,phrase:0,sentence:0,pending:0,changed:0,excluded:0,aliases:0,aliasOpen:0,issued:1}))
const first={localid:firstRelease.id,release:firstRelease,preview:false,environment:'1'.repeat(64),audit:{scope:'all',grades}}
const update={...first,localid:allRelease.id,release:allRelease,previous:{localid:first.localid,release:first.release,plan:{kind:'update',scope:'all'}}}
const entries=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]))
function observations(c){
 const v={candidate:c.localid,at:'2025-01-01T00:00:00.000Z',hash:digest('local'),passed:true}
 return {automatic:{},real:entries(realChecks,()=>({...v,delivered:true,authenticated:true,pcToPhone:true,phoneToPc:true})),
  devices:entries(phones,k=>({...v,model:'Fixture',os:'Test',browser:k.startsWith('iphone')?'Safari':'Chrome',installed:k.endsWith('installed'),
   ...entries(casesFor(k),()=>true),hints:{stable:true,tip:true,hidden:true,ungraded:true}}))}
}
const past=coverage(first,observations(first)).history
const events={...observations(update),review:new Review(update,past,['hints'])}
const fake=areas=>{
 const plan=makePlan(first.localid,update.localid,verificationId(),areas,digest('fixture'))
 const results=plan.required.map(key=>({key,tests:2,listed:2,hash:digest(key)}))
 const excluded=suites.map(suite=>({suite,reason:plan.required.some(k=>jobs[k].suite===suite)?'개별 검사만 실행':'이번 변경에 영향 없음'}))
 assert.ok(verdict(plan,results));assert.ok(!verdict(plan,results.slice(1)))
 return {complete:true,selected:{plan,results,excluded}}
}
const focus=fake(['hints'])
const wrongExemption=structuredClone(focus)
wrongExemption.selected.excluded.pop()
assert.throws(()=>statement('trial',update,events,wrongExemption))
assert.throws(()=>statement('trial',first,events,focus))
assert.throws(()=>statement('trial',{...update,release:{...update.release,app:'v2.0.0'}},events,focus),/전체 검사 대상/)
assert.throws(()=>statement('publish',update,{...events,devices:{}},focus))
assert.throws(()=>transitionStatement('publish',update,events))
assert.deepEqual(focusedReport(update,events,focus).automatic,[])
const f=await betaFixture()
const {db,owner,tester}=f
const sql=migration()
const query=sql=>db.query(sql).then(r=>r.rows)
const ready=r=>f.value('dayling_private.dayling_release_ready($1::jsonb,$2::jsonb,true)',[JSON.stringify(update.release),JSON.stringify(r)])
const state=()=>query('select live,trial,report from dayling_private.beta_settings').then(r=>r[0])
const summary={profiles:0,missing:0,invalid:0,physical:0,externalRequests:0}
try{
 await assert.rejects(db.exec(sql),/verified live release/)
 await db.exec('rollback')
 await f.setRelease('beta',first.release)
 await db.exec(sql)
 assert.equal(await f.value('(select dayling_private.dayling_release_ready(live,report,true) from dayling_private.beta_settings)'),true)
 for(const tag of Object.keys(profiles)){
  const report=focusedReport(update,events,fake([tag]))
  assert.equal(await ready(report),true,tag)
  summary.profiles++
  for(const {key} of report.selection.results){
   const damaged=structuredClone(report)
   damaged.selection.results=damaged.selection.results.filter(x=>x.key!==key)
   assert.equal(await ready(damaged),false,key)
   summary.missing++
  }
 }
 const good=focusedReport(update,events,focus)
 for(const mutate of [
  r=>r.automatic=[...suites],r=>r.selection.results.reverse(),r=>r.selection.plan.areas=[],
  r=>r.selection.plan.areas=['untrusted'],r=>r.selection.plan.areas.push('hints'),
  r=>r.selection.plan.required.pop(),r=>r.selection.plan.tools=digest('wrong'),r=>r.selection.plan.diff=digest('tampered'),
  r=>r.selection.plan.candidate=first.localid,r=>r.selection.excluded.pop(),
  r=>r.selection.results[0].tests=0,r=>r.selection.results[0].hash=r.selection.results[1].hash,
  r=>r.selection.results[0].listed++,r=>delete r.selection.results[0].listed,
  r=>r.services.pop(),r=>r.devices.pop(),r=>r.grades.pop(),r=>r.grades[0].changed++,
  r=>r.securityFix=true,r=>r.impact.devices['android-installed'].current.pop()
 ]){
  const damaged=structuredClone(good);mutate(damaged)
  assert.equal(await ready(damaged),false,String(mutate));summary.invalid++
 }
 await f.enter(owner);await f.enter(tester);await f.set('root')
 // Both full and selected plans may cover a routine update without a phone.
 // Leave actual observations empty. Never convert these into handset proof.
 const routine=structuredClone(update)
 routine.previous.plan.change='routine'
 const current={scope:'all',commit:first.release.commit}
 const facts=observations(routine)
 facts.devices={}
 facts.review=new Review(routine,past,['all'])
 facts.automatic=entries(suites,k=>({candidate:routine.localid,at:'2025-01-01T00:00:00.000Z',hash:digest(k),tests:1,passed:true}))
 const pair={...facts.real.operator,mode:'two-clients',isolated:true,firstToSecond:true,secondToFirst:true,serverMatched:true,pending:0}
 delete pair.pcToPhone
 delete pair.phoneToPc
 facts.real['two-device-online']=pair
 const decideRoutine=(c=routine,e=facts)=>evaluate(c,e,c.previous.plan,current)
 const pass=decideRoutine()
 assert.equal(pass.ready,true)
 assert.deepEqual(pass.unobserved,[...phones])
 assert.deepEqual(pass.hardware,[])
 const full=releaseReport(routine,pass)
 const fullReport={...full,kind:'update',securityFix:false}
 assert.ok(!full.devices.length)
 assert.equal(full.services.at(-1),'two-client-online')
 assert.equal(await ready(fullReport),true)
 const focused=focusedReport(routine,facts,focus)
 assert.equal(focused.simulation.mode,'focused')
 assert.equal(await ready(focused),true)
 for(const mode of [focused,fullReport]){
  for(const mutate of [
   r=>delete r.simulation,r=>r.simulation.mode='invalid',r=>r.simulation.policy='other',r=>r.simulation.baseApp='v2.0.0',
   r=>r.simulation.sync='standard',r=>r.kind='first',r=>r.kind='hotfix',r=>r.securityFix=true,
   r=>r.services.pop(),r=>r.devices.push('iphone-installed'),r=>r.grades[1].complete=0,
   r=>r.simulation.extra=true,r=>r.selection?r.selection.results.pop():r.automatic.pop()
  ]){
   const invalid=structuredClone(mode);mutate(invalid)
   assert.equal(await ready(invalid),false,String(mutate));summary.invalid++
  }
 }
 const structural=structuredClone(routine)
 structural.previous.plan.change='structural'
 const major={...routine,release:{...routine.release,app:'v2.0.0'}}
 assert.equal(decideRoutine(structural).ready,false)
 assert.equal(decideRoutine(major).ready,false)
 assert.throws(()=>statement('trial',structural,facts,focus))
 assert.throws(()=>transitionStatement('publish',major,facts))
 for(const result of [undefined,{...pair,serverMatched:false},{...pair,pending:1},{...pair,mock:true},{...pair,isolated:false},
  {...pair,pcToPhone:true,phoneToPc:true}]){
  assert.equal(decideRoutine(routine,{...facts,real:{...facts.real,'two-device-online':result}}).ready,false)
 }
 assert.equal(decideRoutine(routine,{...facts,devices:{'iphone-installed':null}}).ready,false)
 for(const k of suites)assert.equal(decideRoutine(routine,{...facts,automatic:{...facts.automatic,[k]:undefined}}).ready,false)
 for(const k of realChecks)assert.equal(decideRoutine(routine,{...facts,real:{...facts.real,[k]:undefined}}).ready,false)
 for(const focused of [true,false]){
  await db.exec('begin')
  const step=action=>focused?statement(action,routine,facts,focus):transitionStatement(action,routine,facts)
  assert.equal((await query(step('trial')))[0].action,'trial')
  assert.equal((await query(step('publish'))).length,0)
  await f.set(tester)
  assert.ok((await f.exchange(tester,{'attempts/routine':{n:1}})).accepted)
  await f.set('root')
  assert.equal((await query(step('publish')))[0].action,'publish')
  assert.deepEqual((await state()).report.devices,[])
  assert.equal((await state()).report.simulation.mode,focused?'focused':'full')
  assert.equal((await query(transitionStatement('rollback',routine)))[0].action,'rollback')
  assert.deepEqual((await state()).live,first.release)
  await db.exec('rollback')
 }
 summary.routine=['full','focused']
 const trial=statement('trial',update,events,focus),publish=statement('publish',update,events,focus)
 assert.equal((await query(publish)).length,0)
 await assert.rejects(query(trial.replaceAll(update.release.app,'v2.0.0')),/Invalid focused trial/)
 assert.equal((await query(trial))[0].action,'trial')
 assert.equal((await query(publish)).length,0)
 await f.set(tester)
 assert.ok((await f.exchange(tester,{'attempts/second':{n:1}})).accepted)
 await f.set('root')
 assert.equal((await query(statement('publish',update,events,fake(['login'])))).length,0)
 assert.equal((await query(publish))[0].action,'publish')
 assert.equal((await query(publish)).length,0)
 assert.deepEqual((await state()).live,update.release)
 await db.exec('begin;savepoint targeted')
 // A later full release may replace the scoped one and restore it.
 const third={...update,release:{...allRelease,id:digest('third'),app:'v1.0.2'},
    localid:digest('third edition'),previous:{...update.previous,localid:update.localid,release:update.release}}
 const fresh=observations(third)
 fresh.review=new Review(third,coverage(update,events).history,['all'])
 fresh.automatic=entries(suites,k=>({candidate:third.localid,at:'2025-01-01T00:00:00.000Z',hash:digest(k),tests:1,passed:true}))
 assert.equal((await query(transitionStatement('trial',third,fresh)))[0].action,'trial')
 await f.set(tester)
 assert.ok((await f.exchange(tester,{'attempts/third':{n:2}},1)).accepted)
 await f.set('root')
 assert.equal((await query(transitionStatement('publish',third,fresh)))[0].action,'publish')
 assert.deepEqual((await state()).live,third.release)
 assert.equal((await state()).report.selection,undefined)
 assert.equal((await query(transitionStatement('rollback',third)))[0].action,'rollback')
 assert.deepEqual((await state()).live,update.release)
 // Only one fallback exists. Restore the prior fixture to test rolling
 // a targeted release back to its full base as a separate operation.
 await db.exec('rollback to savepoint targeted')
 assert.equal((await query(transitionStatement('rollback',update)))[0].action,'rollback')
 assert.deepEqual((await state()).live,first.release)
 await db.exec('commit')
 console.log(JSON.stringify({...summary,firstBlocked:true,staged:true,rollback:true}))
}finally{await db.close()}
