import {expect,it} from 'vitest'
import {evaluate,realChecks,suites,phones,type Candidate} from '../scripts/beta-eligibility'
import {gradeNames} from '../scripts/beta-policy'
import {betaFixture} from './betaFixture'
import {firstStatement} from '../scripts/beta-first'
const intro={kind:'first',scope:'intro'}
const localid='0'.repeat(64)
const candidate:Candidate={
 localid,preview:false,release:{id:'1'.repeat(64),app:'0.1.0',commit:'2'.repeat(40),content:'1.0',scope:'intro'},
 audit:{grades:gradeNames.slice(0,3).map(name=>({name,total:10,complete:10,word:6,phrase:3,sentence:1,
  pending:0,changed:0,excluded:0,aliases:0,aliasOpen:0,issued:10}))}
}
const proof={candidate:localid,at:'2020-01-01T00:00:00.000Z',passed:true,hash:'3'.repeat(64)}
const verified={
 automatic:Object.fromEntries(suites.map(k=>[k,{...proof,tests:10}])),
 real:Object.fromEntries(realChecks.map(k=>[k,{...proof}])),
 devices:Object.fromEntries(phones.map(k=>[k,{...proof,model:'fixture',os:'fixture',browser:k.startsWith('iphone')?'Safari':'Chrome',
 installed:k.endsWith('installed'),signIn:true,study:true,listening:true,deniedMic:true,resume:true,offline:true}]))
}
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
