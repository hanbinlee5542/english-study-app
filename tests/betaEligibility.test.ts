import {expect,it} from 'vitest'
import {evaluate,realChecks,suites,phones,type Candidate} from '../scripts/beta-eligibility'
import {gradeNames} from '../scripts/beta-policy'
import {betaFixture} from './betaFixture'
import {firstStatement} from '../scripts/beta-first'
import {transitionStatement} from '../scripts/beta-transition'
import {previousPlan,priorTrialFor} from '../scripts/beta-previous'
const intro={kind:'first',scope:'intro'}
const localid='0'.repeat(64)
const candidate={
 localid,preview:false,release:{id:'1'.repeat(64),app:'0.1.0',commit:'2'.repeat(40),content:'1.0',scope:'intro'},
 audit:{grades:gradeNames.slice(0,3).map(name=>({name,total:10,complete:10,word:6,phrase:3,sentence:1,
  pending:0,changed:0,excluded:0,aliases:0,aliasOpen:0,issued:10}))}
} satisfies Candidate
it('keeps a trial available only when replacing one distinct introductory build',()=>{
 const prior={localid,release:candidate.release}
 const next={...candidate.release,id:'a'.repeat(64)}
 expect(priorTrialFor(prior,next)).toEqual(prior)
 expect(()=>priorTrialFor(prior,candidate.release)).toThrow()
 expect(()=>priorTrialFor({...prior,localid:'short'},next)).toThrow()
 expect(()=>priorTrialFor(prior,{...next,scope:'all'})).toThrow()
 expect(()=>priorTrialFor({...prior,release:{...prior.release,scope:'all'}},next)).toThrow()
})
const proof={candidate:localid,at:'2020-01-01T00:00:00.000Z',passed:true,hash:'3'.repeat(64)}
const verified={
 automatic:Object.fromEntries(suites.map(k=>[k,{...proof,tests:10}])),
 real:Object.fromEntries(realChecks.map(k=>[k,{...proof}])),
 devices:Object.fromEntries(phones.map(k=>[k,{...proof,model:'fixture',os:'fixture',browser:k.startsWith('iphone')?'Safari':'Chrome',
 installed:k.endsWith('installed'),signIn:true,study:true,listening:true,deniedMic:true,resume:true,offline:true}]))
}
const postponed={
 candidate:localid,at:proof.at,hash:proof.hash,status:'deferred',scope:'first-intro',
 checks:['offline-reopen','two-device-sync']
}
const onlineSync={...proof,pcToPhone:true,phoneToPc:true}
function onlineEvidence(){
 const real:Record<string,unknown>={...verified.real,'offline-deferral':postponed,'two-device-online':onlineSync}
 delete real['two-device-sync']
 const devices=Object.fromEntries(phones.map(k=>[k,k==='android-browser'?verified.devices[k]:
  {...verified.devices[k],scope:'online',offline:'deferred'}]))
 return {...verified,real,devices}
}
it('T06 T07 separates online-only acceptance from a completed offline exercise',()=>{
 const evidence=onlineEvidence()
 const result=evaluate(candidate,evidence,intro,null)
 expect(result.ready).toBe(true)
 expect(result.onlineOnly).toBe(true)
 expect(result.deferred).toEqual(['two-device-sync','iphone-browser-offline-reopen','iphone-installed-offline-reopen','android-installed-offline-reopen'])
 expect(evaluate(candidate,verified,intro,null).deferred).toEqual([])
 for(const decision of [undefined,{...postponed,candidate:'a'.repeat(64)},{...postponed,passed:true},
  {...postponed,status:'passed'},{...postponed,at:'2999-01-01T00:00:00.000Z'},{...postponed,checks:['offline-reopen']}]){
  const input={...evidence,real:{...evidence.real,'offline-deferral':decision}}
  const held=evaluate(candidate,input,intro,null)
  expect(held.onlineOnly).toBe(false)
  expect(held.ready).toBe(false)
  expect(held.external).toContain('two-device-sync')
  expect(held.hardware).toContain('android-installed')
 }
})
it('T06 requires all online observations on both platforms before and after installation',()=>{
 for(const key of phones){
  const evidence=onlineEvidence()
  for(const patch of [{signIn:false},{study:false},{listening:false},{deniedMic:false},{resume:false},{offline:false},
   {offline:undefined},{passed:false},{browser:'Edge'},{installed:!key.endsWith('installed')},{os:''},{model:''}]){
   const devices={...evidence.devices,[key]:{...evidence.devices[key],...patch}}
   expect(evaluate(candidate,{...evidence,devices},intro,null).hardware).toEqual([key])
  }
 }
 const input=onlineEvidence()
 delete input.devices['iphone-installed']
 delete input.devices['iphone-browser']
 const result=evaluate(candidate,input,intro,null)
 expect(result.hardware).toEqual(['iphone-browser','iphone-installed'])
 expect(result.ready).toBe(false)
 expect(firstStatement('trial',candidate,input)).toContain('휴대폰 온라인 확인 2 / 4 · iPhone Safari, iPhone 홈 화면 앱')
 expect(()=>firstStatement('publish',candidate,input)).toThrow('개방 조건 미충족')
})
it('T07 still requires online transfer in both directions and all unrelated checks',()=>{
 const evidence=onlineEvidence()
 for(const sync of [undefined,proof,{...onlineSync,pcToPhone:false},{...onlineSync,phoneToPc:false},
  {...onlineSync,candidate:'a'.repeat(64)},{...onlineSync,passed:false}]){
  const input={...evidence,real:{...evidence.real,'two-device-online':sync}}
  expect(evaluate(candidate,input,intro,null).external).toEqual(['two-device-online'])
  expect(()=>firstStatement('publish',candidate,input)).toThrow()
 }
 for(const k of realChecks.filter(k=>k!=='two-device-sync')){
  const real={...evidence.real}
  delete real[k]
  expect(evaluate(candidate,{...evidence,real},intro,null).external).toEqual([k])
 }
 expect(()=>firstStatement('trial',candidate,{...evidence,automatic:{}})).toThrow()
})
it('T06 T07 never carries the first beta decision into a hotfix or expansion',()=>{
 const input=onlineEvidence()
 const live={scope:'intro',commit:candidate.release.commit}
 const hotfix={scope:'intro',kind:'hotfix',reason:'blocked-study',detail:'startup',baseCommit:live.commit,changeReport:'verified'}
 const update={...candidate,release:{...candidate.release,scope:'all' as const},
  audit:{grades:gradeNames.map(name=>({...candidate.audit.grades[0],name}))}}
 for(const result of [evaluate(candidate,input,hotfix,live),evaluate(update,input,{scope:'all',kind:'expand'},live)]){
  expect(result.ready).toBe(false)
  expect(result.onlineOnly).toBe(false)
  expect(result.external).toContain('two-device-sync')
  expect(result.hardware).toContain('android-installed')
 }
})
it('T01 requires affirmative evidence matching all builds, actual devices and live services',()=>{
 const decide=(evidence:unknown)=>evaluate(candidate,evidence,intro,null)
 expect(decide(verified).ready).toBe(true)
 for(const group of ['automatic','devices','real'] as const){
  expect(decide({...verified,[group]:{}}).ready).toBe(false)
  for(const key of Object.keys(verified[group]))for(const patch of [{candidate:'d'.repeat(64)},{passed:false},{hash:''},{at:'invalid'}]){
   const evidence=structuredClone(verified)
   Object.assign(evidence[group][key],patch)
   expect(decide(evidence).ready).toBe(false)
  }
 }
 for(const patch of [{offline:false},{deniedMic:false},{browser:'Chrome'},{installed:false},{model:''},{os:''}]){
  const evidence=structuredClone(verified)
  Object.assign(evidence.devices['iphone-installed'],patch)
  expect(decide(evidence).ready).toBe(false)
 }
 expect(evaluate({...candidate,preview:true},verified,intro,null).ready).toBe(false)
 expect(evaluate(candidate,verified,intro,{scope:'intro',commit:'f'.repeat(40)}).ready).toBe(false)
})

it('T01 T10 T12 keeps the beta closed without evidence, rejects stale cutovers and preserves records on pause',async()=>{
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
  const onlinePublish=firstStatement('publish',candidate,online)
  expect(await apply(onlinePublish)).toEqual([])
  expect(await apply(firstStatement('trial',candidate,online))).toEqual(['trial'])
  expect(await apply(publish)).toEqual([])
  expect(await value("(select report->>'deviceChecks' from dayling_private.beta_settings)")).toBe('online')
  expect(await value("(select report->'deferred'->>0 from dayling_private.beta_settings)")).toBe('two-device-sync')
  await db.exec('begin')
  expect(await apply(onlinePublish)).toEqual(['publish'])
  expect(await value('(select live=trial from dayling_private.beta_settings)')).toBe(true)
  await db.exec('rollback')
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
 ...candidate,localid:nextId,release:{...candidate.release,id:'5'.repeat(64),scope:'all' as const,app:'0.1.0.all'},
 audit:{grades:gradeNames.map(name=>({...candidate.audit.grades[0],name}))},
 previous:{localid,release:candidate.release,plan:{kind:'expand',scope:'all'} as const}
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
 const fix={kind:'hotfix' as const,scope:'intro' as const,reason:'security' as const,
  detail:'private report',baseCommit:prior.commit,changeReport:'protected login'}
 const same={...nextRelease.release,scope:'intro' as const}
 for(const invalid of [{...fix,reason:'layout'},{...fix,baseCommit:'8'.repeat(40)},
  {...fix,detail:''},{...fix,scope:'all'},{kind:'first',scope:'intro'}]){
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
  expect(await value("(select jsonb_array_length(report->'grades') from dayling_private.beta_settings)")).toBe(3)
  expect(await value("(select report->'quotaBlocked' from dayling_private.beta_settings)")).toBe(true)
  await set(friend)
  expect((await access(friend)).release).toEqual(candidate.release)
  expect((await exchange(friend)).documents).toMatchObject({
   'attempts/prior':{answer:'tea'},'attempts/new':{answer:'coffee'},'meta/after':{memo:'kept'}
  })
 }finally{await db.close()}
},50000)
it('T01 T10 replaces only a known closed trial, preserving records and requiring fresh study before release',async()=>{
 const {db,set,enter,owner,tester,exchange,value,access}=await betaFixture()
 const apply=async(sql:string)=>{
  await set('root')
  return (await db.query<{action:string}>(sql)).rows.map(r=>r.action)
 }
 const old={...candidate,localid:'e'.repeat(64),release:{...candidate.release,id:'b'.repeat(64),app:'previous'}}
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
  expect(await apply(change)).toEqual([])
  expect(await apply(firstStatement('trial',old,oldProof))).toEqual(['trial'])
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
  expect(await apply(firstStatement('replace-trial',{...old,priorTrial:priorTrialFor(candidate,old.release)},oldProof,candidate))).toEqual([])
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
  ...nextRelease,release:{...nextRelease.release,scope:'intro' as const},
  previous:{localid,release:candidate.release,plan:{kind:'hotfix' as const,scope:'intro' as const,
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
