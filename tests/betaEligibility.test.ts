import {expect,it} from 'vitest'
import {readdirSync,readFileSync} from 'node:fs'
import {evaluate,realChecks,suites,phones,type Candidate} from '../scripts/beta-eligibility'
import {casesFor} from '../scripts/beta-impact'
import {currentLog,planExclusions,phoneCheckSQL,iphoneVoiceSQL,verificationId} from '../scripts/beta-verification'
import {gradeNames} from '../scripts/beta-policy'
import {betaFixture} from './betaFixture'
import {firstStatement} from '../scripts/beta-first'
import {transitionStatement} from '../scripts/beta-transition'
import {previousPlan,priorTrialFor} from '../scripts/beta-previous'
const first={kind:'first',scope:'all'}
const localid='0'.repeat(64)
const candidate={
 localid,preview:false,release:{id:'1'.repeat(64),app:'v1.0.0',commit:'2'.repeat(40),content:'1.0',scope:'all'},
 audit:{grades:gradeNames.map(name=>({name,total:10,complete:10,word:6,phrase:3,sentence:1,
  pending:0,changed:0,excluded:0,aliases:0,aliasOpen:0,issued:10}))}
} satisfies Candidate
const legacy={...candidate,localid:'e'.repeat(64),release:{...candidate.release,scope:'intro' as const,id:'b'.repeat(64),app:'0.1.0-beta.previous'}}
it('T06 T07 keeps every browser connectivity switch inside the phone guard',()=>{
 const files=readdirSync('tests',{recursive:true,encoding:'utf8'}).filter(name=>/\.[cm]?[jt]sx?$/.test(name))
 // Include custom fixtures such as the service-worker upgrade workflow.
 const direct=files.filter(name=>/\.setOffline\s*\(/.test(readFileSync('tests/'+name,'utf8')))
 expect(direct).toEqual(['offline.ts'])
})
it('T01 binds each automatic result to the exact package, suite and verification plan',()=>{
 const same=verificationId()
 const changed=verificationId(key=>Buffer.from(key+'/changed'))
 expect(same).not.toBe(changed)
 const fake=(key:string)=>Buffer.from(key)
 const base=verificationId(fake)
 expect(verificationId(key=>fake(key+(key===phoneCheckSQL?' edited':'')))).not.toBe(base)
 expect(verificationId(key=>fake(key+(key===iphoneVoiceSQL?' edited':'')))).not.toBe(base)
 const paths=planExclusions.map(path=>path.replace(':(top,exclude,literal)',''))
 expect(new Set(paths).size).toBe(paths.length)
 for(const name of paths){
  expect(name).toMatch(/^(?:scripts\/(?:beta-(?:candidate|regression|eligibility|first|transition|verification|impact|impact-files)|check-beta-browsers)\.(?:ts|mjs)|supabase\/migrations\/\d+_dayling_(?:mobile_offline_checks|impact_review)\.sql|tests\/[A-Za-z]+(?:\.(?:e2e|spec|test))?\.ts|playwright(?:\.[a-z]+)?\.config\.ts)$/)
  expect(verificationId(key=>fake(key+(key===name?' edited':'')))).not.toBe(base)
 }
 const log=[localid,'2026-01-01T00:00:00.000Z','unit',same].join(' ')
 expect(currentLog(log,localid,same,'unit')).toBe(true)
 expect(currentLog(log,localid,same,'pc')).toBe(false)
 expect(currentLog(log,localid,changed,'unit')).toBe(false)
 expect(currentLog(log,legacy.localid,same,'unit')).toBe(false)
 expect(currentLog(log.split(' ').slice(0,3).join(' '),localid,same,'unit')).toBe(false)
})
it('T01 accepts a distinct closed trial from either scope only when staging an all-grade v1.0.0',()=>{
 const prior={localid,release:candidate.release}
 const next={...candidate.release,id:'a'.repeat(64)}
 expect(priorTrialFor(prior,next)).toEqual(prior)
 expect(priorTrialFor(legacy,next).release).toEqual(legacy.release)
 expect(()=>priorTrialFor(prior,candidate.release)).toThrow()
 expect(()=>priorTrialFor({...prior,localid:'short'},next)).toThrow()
 expect(()=>priorTrialFor(prior,{...next,scope:'intro'})).toThrow()
 expect(()=>priorTrialFor(legacy,{...next,app:'v1.0.1'})).toThrow()
})
const proof={candidate:localid,at:'2020-01-01T00:00:00.000Z',passed:true,hash:'3'.repeat(64)}
const verified={
 automatic:Object.fromEntries(suites.map(k=>[k,{...proof,tests:10}])),
 real:Object.fromEntries(realChecks.map(k=>[k,{...proof,...k==='two-device-online'?{pcToPhone:true,phoneToPc:true}:k==='external-mail'?{delivered:true,authenticated:true}:{}}])),
 devices:Object.fromEntries(phones.map(k=>[k,{...proof,model:'fixture',os:'fixture',browser:k.startsWith('iphone')?'Safari':'Chrome',
  installed:k.endsWith('installed'),...Object.fromEntries(casesFor(k).map(test=>[test,
    test==='hints'?{stable:true,tip:true,hidden:true,ungraded:true}:true]))}]))
}
function onlineEvidence(){
 const real:Record<string,unknown>={...verified.real,'offline-deferral':{...proof,status:'deferred',scope:'first-intro'}}
 return {...verified,real,devices:{...verified.devices,'android-installed':{...verified.devices['android-installed'],offline:'deferred'}}}
}
it('T01 rejects partial, mislabeled, rounded and out-of-date inventory before the server is changed',()=>{
 const real=candidate.audit.grades
 for(const test of [legacy,{...candidate,release:{...candidate.release,app:'v1.0.1'}},
  {...candidate,release:{...candidate.release,app:'0.1.0-beta.123.all'}},
  {...candidate,audit:{grades:real.slice(0,-1)}},{...candidate,audit:{grades:[...real,real[6]]}},
  ...['pending','changed','aliasOpen','excluded'].map((issue,n)=>({...candidate,
   audit:{grades:real.map(g=>g.name===(n===1?'A1':'C2')?{...g,[issue]:1}:g)}}))]){
  expect(evaluate(test,verified,first,null).ready).toBe(false)
  expect(()=>firstStatement('trial',test,verified)).toThrow()
  expect(()=>firstStatement('publish',test,verified)).toThrow()
 }
})
it('T06 T07 requires Android offline restarts, online transfers, mic retry, fallback and iPhone app silent media',()=>{
 const old=evaluate(candidate,onlineEvidence(),first,null)
 expect(old.ready).toBe(false)
 expect(old.external).toEqual([])
 expect(old.hardware).toContain('android-installed')
 for(const name of phones){
  for(const key of casesFor(name)){
   const evidence=structuredClone(verified)
   Object.assign(evidence.devices[name],{[key]:false})
   expect(evaluate(candidate,evidence,first,null).hardware).toEqual([name])
  }
 }
 expect(realChecks).toEqual(['check-https','beta-https','external-mail','invited-study','operator','free-tier','two-device-online'])
 for(const key of ['pcToPhone','phoneToPc']){
  const evidence=structuredClone(verified)
  Object.assign(evidence.real['two-device-online'],{[key]:false})
  // A retired service record cannot stand in for a missing online direction.
  Object.assign(evidence.real,{'two-device-sync':proof})
  expect(evaluate(candidate,evidence,first,null).external).toEqual(['two-device-online'])
  expect(()=>firstStatement('publish',candidate,evidence)).toThrow()
 }
})
it('T06 T07 retains real Galaxy evidence while both iPhone environments stay mandatory',()=>{
 const devices={'android-browser':verified.devices['android-browser']}
 const result=evaluate(candidate,{...verified,devices},first,null)
 expect(result).toMatchObject({ready:false,automatic:[],external:[],hardware:['iphone-browser','iphone-installed','android-installed']})
 const trial=firstStatement('trial',candidate,{...verified,devices})
 expect(trial).not.toMatch(/two-device-sync|오프라인 기록 병합/)
 expect(trial).toContain('휴대폰 종합 시험 1 / 4')
 expect(trial).toContain('dayling-all-v3')
 expect(()=>firstStatement('publish',candidate,{...verified,devices})).toThrow()
 const phonesPending={...devices,'android-installed':verified.devices['android-installed']}
 expect(evaluate(candidate,{...verified,devices:phonesPending},first,null).hardware).toEqual(['iphone-browser','iphone-installed'])
 expect(()=>firstStatement('publish',candidate,{...verified,devices:phonesPending})).toThrow()
 expect(firstStatement('publish',candidate,verified)).not.toContain('two-device-sync')
})
it('T01 requires affirmative evidence matching all builds, actual devices and live services',()=>{
 const decide=(evidence:unknown)=>evaluate(candidate,evidence,first,null)
 expect(decide(verified).ready).toBe(true)
 for(const group of ['automatic','devices','real'] as const){
  expect(decide({...verified,[group]:{}}).ready).toBe(false)
  for(const key of Object.keys(verified[group]))for(const patch of [{candidate:'d'.repeat(64)},{passed:false},{hash:''},{at:'invalid'}]){
   const evidence=structuredClone(verified)
   Object.assign(evidence[group][key],patch)
   expect(decide(evidence).ready).toBe(false)
  }
 }
 for(const patch of [{silentMedia:false},{deniedMic:false},{browser:'Chrome'},{installed:false},{model:''},{os:''}]){
  const evidence=structuredClone(verified)
  Object.assign(evidence.devices['iphone-installed'],patch)
  expect(decide(evidence).ready).toBe(false)
 }
 expect(evaluate({...candidate,preview:true},verified,first,null).ready).toBe(false)
 expect(evaluate(candidate,verified,first,{scope:'intro',commit:'f'.repeat(40)}).ready).toBe(false)
})

it('T01 T10 T12 keeps friends out without evidence, rejects stale cutovers and preserves records on pause',async()=>{
 const pending={...verified,devices:{},real:{'check-https':proof,'beta-https':proof}}
 const trial=firstStatement('trial',candidate,pending)
 const publish=firstStatement('publish',candidate,verified)
 const pause=firstStatement('save',candidate,null)
 expect(()=>firstStatement('trial',candidate,{...pending,automatic:{}})).toThrow()
 expect(()=>firstStatement('trial',candidate,{...pending,real:{}})).toThrow()
 expect(()=>firstStatement('publish',candidate,pending)).toThrow()
 const {db,set,enter,owner,tester,exchange,manage,person,access,value}=await betaFixture()
 const apply=async(sql:string)=>{
  await set('root')
  return (await db.query<{action:string}>(sql)).rows.map(r=>r.action)
 }
 try{
  expect(await apply(publish)).toEqual([])
  expect(await apply(trial)).toEqual(['trial'])
  expect(await apply(publish)).toEqual([])
  await enter(owner)
  const friend=person('participant@example.test')
  expect((await manage('enroll',friend.name)).members[0].status).toBe('closed')
  await enter(tester)
  expect((await access(tester)).release).toEqual(candidate.release)
  expect((await exchange(tester,{'attempts/example':{done:true}})).accepted).toBe(true)
  const old={...candidate,localid:'e'.repeat(64)}
  expect(await apply(publish.replaceAll(candidate.localid,old.localid))).toEqual([])
  await db.exec(`update dayling_private.beta_settings set report=report||'{"quotaBlocked":true}'::jsonb`)
  expect(await apply(publish)).toEqual([])
  await db.exec(`update dayling_private.beta_settings set report=report-'quotaBlocked'`)
  const online=onlineEvidence()
  expect(()=>firstStatement('publish',candidate,online)).toThrow()
  expect(await apply(firstStatement('trial',candidate,online))).toEqual(['trial'])
  expect(await value("(select report->>'deviceChecks' from dayling_private.beta_settings)")).toBe('full')
  expect(await value("(select report->'deferred' from dayling_private.beta_settings)")).toEqual([])
  expect(await value("(select live is null from dayling_private.beta_settings)")).toBe(true)
  expect(await apply(firstStatement('trial',candidate,verified))).toEqual(['trial'])
  expect(await apply(publish)).toEqual(['publish'])
  expect(await apply(publish)).toEqual([])
  expect(await apply(trial)).toEqual([])
  await enter(friend)
  expect((await access(friend)).release).toEqual(candidate.release)
  expect((await exchange(friend,{'meta/new':{memo:'saved'}})).accepted).toBe(true)
  expect(await apply(pause.replaceAll(candidate.release.id,'d'.repeat(64)))).toEqual([])
  expect(await apply(pause)).toEqual(['pause'])
  expect(await apply(publish)).toEqual([])
  expect(await value("(select count(*)::int from dayling_private.dayling_documents)")).toBe(2)
  await set(friend)
  expect((await access(friend)).allowed).toBe(false)
  await expect(exchange(friend)).rejects.toThrow(/Beta access required/)
  await set(owner)
  expect((await manage()).members[0].status).toBe('closed')
 }finally{await db.close()}
},40000)
const nextId='4'.repeat(64)
const nextRelease={
 ...candidate,localid:nextId,release:{...candidate.release,id:'5'.repeat(64),scope:'all' as const,app:'v1.1.0'},
 audit:{grades:gradeNames.map(name=>({...candidate.audit.grades[0],name}))},
 previous:{localid,release:candidate.release,plan:{kind:'update',scope:'all'} as const}
}
const nextProof=JSON.parse(JSON.stringify(verified).replaceAll(localid,nextId)) as typeof verified

it('T09 T10 pins the immediate predecessor and rejects skipped gates or an unsafe security rollback',()=>{
 expect(()=>transitionStatement('publish',nextRelease,verified)).toThrow()
 expect(()=>transitionStatement('trial',{...nextRelease,preview:true},nextProof)).toThrow()
 expect(()=>transitionStatement('trial',{...nextRelease,previous:undefined},nextProof)).toThrow()
 expect(()=>transitionStatement('publish',nextRelease,{...nextProof,devices:{}})).toThrow()
 expect(()=>transitionStatement('publish',nextRelease,JSON.parse(JSON.stringify(onlineEvidence()).replaceAll(localid,nextId)))).toThrow()
 const broken=structuredClone(nextRelease)
 broken.audit.grades[6].aliasOpen=1
 expect(()=>transitionStatement('trial',broken,nextProof)).toThrow()
 const prior=candidate.release
 const fix={kind:'hotfix' as const,scope:'all' as const,reason:'security' as const,
  detail:'private report',baseCommit:prior.commit,changeReport:'protected login'}
 const same={...nextRelease.release,scope:'all' as const}
 for(const invalid of [{...fix,reason:'layout'},{...fix,baseCommit:'8'.repeat(40)},
  {...fix,detail:''},{...fix,scope:'intro'},{kind:'first',scope:'intro'}]){
  expect(()=>previousPlan(prior,same,invalid)).toThrow()
 }
 const emergency={...candidate,localid:nextId,release:same,previous:{...nextRelease.previous,plan:fix}}
 expect(transitionStatement('trial',emergency,nextProof)).not.toContain('private report')
 expect(transitionStatement('publish',emergency,nextProof)).toContain('보안 긴급 수정')
 expect(()=>transitionStatement('rollback',emergency,null)).toThrow('보안')
 expect(transitionStatement('pause',emergency,null)).toContain('live=null')
})

it('T10 T11 advances trial and live separately, keeps the invitation and restores the same records after rollback',async()=>{
 const {db,set,enter,owner,tester,manage,exchange,person,access,value}=await betaFixture()
 const apply=async(sql:string)=>{
  await set('root')
  return (await db.query<{action:string}>(sql)).rows.map(r=>r.action)
 }
 const change=(step:string)=>transitionStatement(step,nextRelease,step==='publish'||step==='trial'?nextProof:null)
 const friend=person('learning@example.test'),revoked=person('revoked@example.test')
 try{
  await enter(owner)
  for(const who of [friend,revoked])expect((await manage('enroll',who.name)).error).toBeUndefined()
  expect(await apply(change('trial'))).toEqual([])
  expect(await apply(firstStatement('trial',candidate,verified))).toEqual(['trial'])
  await enter(tester)
  expect((await exchange(tester,{'attempts/first':{example:true}})).accepted).toBe(true)
  expect(await apply(firstStatement('publish',candidate,verified))).toEqual(['publish'])
  await enter(revoked)
  await enter(friend)
  expect((await exchange(friend,{'attempts/prior':{answer:'tea'}})).accepted).toBe(true)
  await set(owner)
  expect((await manage('revoke',revoked.name,1)).error).toBeUndefined()
  expect(await apply(change('publish'))).toEqual([])
  expect(await apply(change('trial'))).toEqual(['trial'])
  expect(await apply(change('cancel-trial'))).toEqual(['rollback'])
  expect(await apply(change('cancel-trial'))).toEqual([])
  expect(await apply(change('trial'))).toEqual(['trial'])
  await set(friend)
  expect((await access(friend)).release).toEqual(candidate.release)
  await set(tester)
  expect((await access(tester)).release).toEqual(nextRelease.release)
  // An old attempt on a different version cannot satisfy the new trial.
  expect(await apply(change('publish'))).toEqual([])
  await set(tester)
  expect((await exchange(tester,{'attempts/new':{example:true}},1)).accepted).toBe(true)
  expect(await apply(change('trial'))).toEqual(['trial'])
  await db.exec(`update dayling_private.beta_settings set report=report||'{"quotaBlocked":true}'::jsonb`)
  expect(await apply(change('publish'))).toEqual([])
  await db.exec("update dayling_private.beta_settings set report=report-'quotaBlocked'")
  expect(await apply(change('publish'))).toEqual(['publish'])
  expect(await apply(change('publish'))).toEqual([])
  expect(await apply(change('cancel-trial'))).toEqual([])
  expect(await value("(select jsonb_array_length(report->'grades') from dayling_private.beta_settings)")).toBe(7)
  await set(revoked)
  expect((await access(revoked)).allowed).toBe(false)
  await expect(exchange(revoked)).rejects.toThrow(/Beta access required/)
  await set(friend)
  expect((await access(friend)).release).toEqual(nextRelease.release)
  expect((await exchange(friend,{'attempts/new':{answer:'coffee'},'meta/after':{memo:'kept'}},1)).accepted).toBe(true)
  await set('root')
  await db.exec(`update dayling_private.beta_settings set report=report||'{"quotaBlocked":true}'::jsonb`)
  expect(await apply(change('rollback'))).toEqual(['rollback'])
  expect(await apply(change('rollback'))).toEqual([])
  expect(await apply(change('pause'))).toEqual([])
  expect(await value("(select jsonb_array_length(report->'grades') from dayling_private.beta_settings)")).toBe(7)
  expect(await value("(select report->'quotaBlocked' from dayling_private.beta_settings)")).toBe(true)
  await set(friend)
  expect((await access(friend)).release).toEqual(candidate.release)
  expect((await exchange(friend)).documents).toMatchObject({
   'attempts/prior':{answer:'tea'},'attempts/new':{answer:'coffee'},'meta/after':{memo:'kept'}
  })
 }finally{await db.close()}
},50000)
it('T01 T10 replaces only a known closed trial, preserving records and requiring fresh study before release',async()=>{
 const {db,set,enter,owner,tester,exchange,value,access}=await betaFixture(legacy)
 const apply=async(sql:string)=>{
  await set('root')
  return (await db.query<{action:string}>(sql)).rows.map(r=>r.action)
 }
 const old=legacy
 const oldProof=JSON.parse(JSON.stringify(verified).replaceAll(localid,old.localid))
 const replacement={...candidate,priorTrial:priorTrialFor(old,candidate.release)}
 const change=firstStatement('replace-trial',replacement,verified,old)
 expect(()=>firstStatement('replace-trial',candidate,verified,old)).toThrow()
 expect(()=>firstStatement('replace-trial',replacement,verified,{...old,localid:'d'.repeat(64)})).toThrow()
 expect(()=>firstStatement('replace-trial',replacement,verified,{...old,release:{...old.release,app:'elsewhere'}})).toThrow()
 const stage=firstStatement('trial',candidate,verified)
 const publish=firstStatement('publish',candidate,verified)
 for(const prior of [undefined,candidate,{...old,preview:true},{...old,localid:'oops'}]){
  expect(()=>firstStatement('replace-trial',replacement,verified,prior)).toThrow()
 }
 expect(()=>firstStatement('replace-trial',replacement,oldProof,old)).toThrow()
 expect(()=>firstStatement('trial',candidate,verified,old)).toThrow()
 try{
  await enter(owner)
  expect(()=>firstStatement('trial',old,oldProof)).toThrow()
  await set('root')
  await expect(db.exec('update dayling_private.beta_settings set live=trial')).rejects.toThrow()
  expect(await value('(select live is null from dayling_private.beta_settings)')).toBe(true)
  await enter(tester)
  expect((await exchange(tester,{'attempts/previous':{done:true}})).accepted).toBe(true)
  expect(await apply(stage)).toEqual([])
  expect(await apply(change.replaceAll(old.localid,'f'.repeat(64)))).toEqual([])
  expect(await apply(change)).toEqual(['trial'])
  expect(await apply(change)).toEqual([])
  expect(await value('(select live is null from dayling_private.beta_settings)')).toBe(true)
  expect(await apply(publish)).toEqual([])
  await set(tester)
  expect((await access(tester)).release).toEqual(candidate.release)
  expect((await exchange(tester,{'attempts/updated':{done:true}},1)).accepted).toBe(true)
  expect(await apply(stage)).toEqual(['trial'])
  expect(await apply(publish)).toEqual(['publish'])
  expect(()=>priorTrialFor(candidate,old.release)).toThrow()
  expect(await value('(select count(*)::int from dayling_private.dayling_documents)')).toBe(2)
 }finally{await db.close()}
},30000)
it('T09 T10 a paused release stays closed until a tested repair, with no rollback to the fault',async()=>{
 const {db,set,owner,tester,enter,exchange,access,manage,person,value}=await betaFixture()
 const apply=async(sql:string)=>{
  await set('root')
  return (await db.query<{action:string}>(sql)).rows.map(row=>row.action)
 }
 const friend=person('returning@example.test')
 const repair=(reason:'security'|'lost-progress')=>({
  ...nextRelease,release:{...nextRelease.release,scope:'all' as const},
  previous:{localid,release:candidate.release,plan:{kind:'hotfix' as const,scope:'all' as const,
   reason,baseCommit:candidate.release.commit,detail:'local incident',changeReport:'fixed and tested'}}
 })
 const secured=repair('security')
 const fixed=repair('lost-progress')
 const initial=firstStatement('trial',candidate,verified)
 const reopened=transitionStatement('publish',fixed,nextProof)
 try{
  await enter(owner)
  await manage('enroll',friend.name)
  expect(await apply(initial)).toEqual(['trial'])
  await enter(tester)
  await exchange(tester,{'attempts/initial':{n:1}})
  expect(await apply(firstStatement('publish',candidate,verified))).toEqual(['publish'])
  await enter(friend)
  await exchange(friend,{'attempts/old':{answer:'tea'}})
  await set('root')
  await db.exec('begin')
  expect(await apply(firstStatement('security',candidate,null))).toEqual(['pause'])
  expect(await apply(initial)).toEqual([])
  expect(await apply(transitionStatement('trial',nextRelease,nextProof))).toEqual([])
  expect(await apply(transitionStatement('trial',fixed,nextProof))).toEqual([])
  expect(await apply(transitionStatement('trial',secured,nextProof))).toEqual(['trial'])
  expect(await apply(transitionStatement('cancel-trial',secured,null))).toEqual(['rollback'])
  expect(await value('(select trial is null and live is null from dayling_private.beta_settings)')).toBe(true)
  await db.exec('rollback')
  expect(await apply(firstStatement('save',candidate,null))).toEqual(['pause'])
  await set(tester)
  // The test identity may still sign in while there is no study release.
  expect((await access(tester)).release).toBeNull()
  await expect(exchange(tester)).rejects.toThrow(/Beta access required/)
  expect(await apply(transitionStatement('trial',fixed,nextProof))).toEqual(['trial'])
  await set(friend)
  expect((await access(friend)).allowed).toBe(false)
  expect(await apply(reopened)).toEqual([])
  await set(tester)
  expect((await access(tester)).release).toEqual(fixed.release)
  await exchange(tester,{'attempts/second':{n:2}},1)
  expect(await apply(reopened)).toEqual(['publish'])
  expect(await apply(transitionStatement('rollback',fixed,null))).toEqual([])
  expect(await value("(select not (report ?| array['paused','upcoming','rollback']) from dayling_private.beta_settings)")).toBe(true)
  await set(friend)
  expect((await access(friend)).release).toEqual(fixed.release)
  expect((await exchange(friend)).documents).toMatchObject({'attempts/old':{answer:'tea'}})
  expect(await apply(transitionStatement('pause-security',fixed,null))).toEqual(['pause'])
  expect(await value("(select report->'paused'->'security' from dayling_private.beta_settings)")).toBe(true)
  expect(await apply(reopened)).toEqual([])
  expect(await apply(transitionStatement('rollback',fixed,null))).toEqual([])
 }finally{await db.close()}
},50000)
it('T01 a report with an omitted grade, deferral, missing service or new identity cannot open the database',async()=>{
 const {db,set,value}=await betaFixture()
 try{
  await set('root')
  await db.query(firstStatement('trial',candidate,verified))
  const report=await value<Record<string,unknown>>('(select report from dayling_private.beta_settings)')
  expect(report).toMatchObject({policy:'dayling-all-v3',deviceChecks:'full',deferred:[],candidateId:localid,services:realChecks})
  const grades=report.grades as {name:string,total:number,complete:number}[]
  const bad=[
   {candidateId:'f'.repeat(64)},{candidate:'v1.0.1'},{packageId:'f'.repeat(64)},
   {grades:grades.slice(0,6)},{grades:grades.map(r=>r.name==='C2'?{...r,aliasOpen:1}:r)},
   ...['pending','changed','excluded'].map(k=>({grades:grades.map(r=>r.name==='A1'?{...r,[k]:1}:r)})),
   {grades:grades.map(r=>r.name==='B1'?{...r,total:0,complete:0}:r)},
   {deviceChecks:'online'},{deferred:['two-device-sync']},{devices:phones.slice(0,3)},
   ...phones.map(key=>({devices:phones.filter(k=>k!==key)})),
   ...realChecks.map(key=>({services:realChecks.filter(k=>k!==key)})),
   {services:[...realChecks,'two-device-sync']},{services:[...realChecks.slice(0,-1),'free-tier']},
   {automatic:suites.slice(0,-1)},{blocks:['휴대폰 확인']},
   {policy:'dayling-all-v1'},{policy:'dayling-all-v2'},{policy:'legacy'}
  ]
  for(const change of bad){
   await expect(db.query('update dayling_private.beta_settings set live=trial,report=$1::jsonb',
    [JSON.stringify({...report,...change})])).rejects.toThrow()
  }
  expect(await value('(select live is null from dayling_private.beta_settings)')).toBe(true)
  expect(await value("(select count(*)::int from dayling_private.beta_events where action='publish')")).toBe(0)
 }finally{await db.close()}
},40000)

it('T07 refreshes the same closed trial under the new policy without moving its initial score or enrolment',async()=>{
 const {db,set,enter,owner,tester,exchange,manage,person,access,value,code}=await betaFixture()
 const partial={...verified,devices:{'android-browser':verified.devices['android-browser']}}
 const stage=firstStatement('trial',candidate,partial),open=firstStatement('publish',candidate,verified)
 const student=person('held@example.test')
 const run=async(sql:string)=>{
  await set('root')
  return (await db.query<{action:string}>(sql)).rows.map(row=>row.action)
 }
 try{
  await enter(owner)
  await manage('enroll',student.name)
  expect(await run(stage)).toEqual(['trial'])
  await enter(tester)
  await exchange(tester,{'attempts/first':{n:1}})
  await set('root')
  const settings='dayling_private.beta_settings'
  const proof=await value<Record<string,unknown>>('(select report from '+settings+')')
  expect(proof).toMatchObject({beforeAttempts:0,devices:['android-browser'],services:realChecks})
  // A report from before the checklist change remains closed until refreshed.
  const old={...proof,policy:'dayling-all-v1',blocks:['old report']}
  await db.query('update '+settings+' set report=$1::jsonb',[JSON.stringify(old)])
  expect(await run(open)).toEqual([])
  expect(await run(stage)).toEqual(['trial'])
  expect(await value('(select report from '+settings+')')).toEqual(proof)
  expect(await value('(select live is null from '+settings+')')).toBe(true)
  expect(await value('(select count(*)::int from dayling_private.dayling_documents)')).toBe(1)
  for(const role of ['anon','authenticated']){
   expect(await value("has_function_privilege($1::name,'dayling_private.dayling_release_ready(jsonb,jsonb,boolean)','execute')",[role])).toBe(false)
  }
  expect(await code('begin',student,student.id)).toBe('denied')
  expect(await run(firstStatement('trial',candidate,verified))).toEqual(['trial'])
  expect(await run(open)).toEqual(['publish'])
  await enter(student)
  expect((await access(student)).release).toEqual(candidate.release)
 }finally{await db.close()}
},40000)

it('T09 compares stable numeric versions and rejects equal, lower or preview updates and repairs',()=>{
 const previous={...candidate.release,app:'v1.9.9'}
 const next=(app:string)=>({...nextRelease.release,app})
 const plan=nextRelease.previous.plan
 for(const app of ['v1.9.9','v1.9.8','v1.10.0-beta.1','v1.010.0','V2.0.0','2.0.0','v2.0.0+build'])
  expect(()=>previousPlan(previous,next(app),plan)).toThrow()
 for(const app of ['v1.10.0','v2.0.0'])
  expect(previousPlan(previous,next(app),plan).plan.kind).toBe('update')
})
