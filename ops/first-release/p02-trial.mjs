// Run from the repository root. The one-time SQL is emitted for review
// only after both independent HTTPS checks. Publishing is not supported.
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {candidate,receipts,decision} from '../../scripts/beta-candidate.mjs'
import {buildPreview,execute,receipt,scopeDir} from '../verification/jobs.mjs'
import {begin,finish,review} from '../verification/proof.mjs'
import {planFor} from './p02-proof.mjs'
import {trialReport,migration,stage} from './p02-server.mjs'

const [, ,action='status',extra]=process.argv
if(extra||!['run','status','migration','trial'].includes(action))throw Error('P02 지정 계정 시험 전용 명령이에요.')
const c=candidate(),plan=planFor(c)
const stable=()=>{
 const latest=candidate()
 if(latest.localid!==c.localid||planFor(latest).id!==plan.id)throw Error('시험 중 판본·검사 범위가 변경됐어요.')
}
const dir=scopeDir(c.folder,plan.id)
const result=()=>review(c.folder,plan)
function summary(){
 const r=result(),s=decision(c)
 const status={
  candidate:c.localid,package:c.release.id,base:plan.base,comparison:s.impact?.areas,
  selected:plan.required,passed:r.selected.results.map(({key,tests})=>({key,tests})),
  tests:r.tests,failed:r.failed,pending:r.pending,excluded:r.selected.excluded,
  scopedComplete:r.complete,fullSuites:[],servicesPending:s.external,phoneEvidence:s.impact?.devices,canPublish:false
 }
 const json=JSON.stringify(status,null,2)
 writeFileSync(c.folder+'/p02-status.json',json+'\n')
 console.log(json)
}
if(action==='run'&&!result().complete){
 begin(c.folder,plan)
 writeFileSync(dir+'/plan.json',JSON.stringify(plan,null,2)+'\n')
 const remaining=plan.required.filter(k=>!receipt(c.folder,plan,k))
 execFileSync(process.execPath,['ops/first-release/p02-test.mjs'],{stdio:'inherit',windowsHide:true})
 execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--noEmit'],{stdio:'inherit',windowsHide:true})
 buildPreview(remaining)
 for(const key of remaining){
  console.log('Start',key)
  execute(c.folder,plan,key)
  const r=receipt(c.folder,plan,key)
  if(!r)throw Error('검사 결과 확인 실패 · '+key)
  console.log('Pass',key,r.tests)
 }
 stable()
 finish(c.folder,plan)
}
if(action==='run'||action==='status'){
 summary()
 if(action==='run'&&!result().complete)process.exitCode=2
}else{
 stable()
 const report=trialReport(c,receipts(c).evidence,plan,result())
 process.stdout.write(action==='migration'?migration(report):stage(report))
}
