import {expect,it} from 'vitest'
import {evaluate,realChecks,suites,phones,type Candidate} from '../scripts/beta-eligibility'
import {gradeNames} from '../scripts/beta-policy'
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
