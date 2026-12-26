// A closed trial only. This module is loaded by the P02 command, never by
// the publisher, the ordinary eight suites or the next-update command.
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
import {acceptedBuild} from './decision.mjs'
import {archivedRelease} from '../../scripts/beta-previous.ts'
import {difference} from '../../scripts/beta-impact-files.ts'
import {currentLog} from '../../scripts/beta-verification.ts'
import {suites} from '../../scripts/beta-eligibility.ts'
import {jobs,profiles} from '../verification/jobs.mjs'
import {makePlan} from '../verification/proof.mjs'
import {digest,policyId} from '../verification/scope.mjs'

export const source=acceptedBuild.candidate
export const policy='dayling-p02-trial-v1'
export const prior={id:acceptedBuild.archive,scope:'all',commit:'0af98ca04771265f76553f822a63f3b077ef5b74',app:'v1.0.0',content:'2026.12.26.305'}
const changes={
 'src/domain/catalog.ts':'2071fc3754b5d8576d055cfb9b7a791bf8b20274',
 'src/domain/hints.ts':'4e589fdc7ec780939b49b7aa8046578aa9942468',
 'src/domain/plan.ts':'b2e3164df00bbc097ea17ad68a5d500715891340',
 'src/styles/study.css':'0ff4a6ba8e2e103e0402d3e5493448c27ba6faab',
 'src/ui/Study.tsx':'de16c2f8f5bd710d2f7664f314e664959e6edb97'
}
const selected={
 'p02-unit':{suite:'unit',files:['validation','content','learning','hints','betaImpact'].map(f=>'tests/'+f+'.test.ts')},
 'p02-trial':{suite:'beta',file:'beta.e2e.ts',pattern:'T05 P02|T01 T06|T10 a replacement trial'}
}
for(const suite of ['pc','mobile']){
 for(const [name,pattern] of Object.entries({
  gradeFlow:'P02|G25.*market',practice:'P02|spelling|F03.*hint',preferences:'L04, L05|L03, L04',
  library:'P02',problemTypes:'available hints|keeps hint controls'
 }))selected['p02-'+name+'-'+suite]={suite,file:name+'.spec.ts',pattern}
}
export const keys=Object.keys(selected).sort()
Object.assign(jobs,selected)
profiles['p02-trial']=keys
const git=(...args)=>execFileSync('git',args,{windowsHide:true,encoding:'utf8'}).trim()
const tools=()=>digest(JSON.stringify([policyId(),...['proof','trial','server','test'].map(name=>
 digest(readFileSync(new URL('./p02-'+name+'.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n')))]))

// Validate the archived base as a base. No old result gets a new ID.
function oldReceipts(folder){
 for(const suite of suites){
  const path=folder+'/results/'+suite,receipt=JSON.parse(readFileSync(path+'.json','utf8')),log=readFileSync(path+'.log')
  if(receipt.passed!==true||receipt.candidate!==source||receipt.verification!==acceptedBuild.verification||
   !Number.isSafeInteger(receipt.tests)||receipt.tests<=0||receipt.hash!==digest(log)||
   !currentLog(log.toString('utf8',0,256).split('\n')[0],source,acceptedBuild.verification,suite))
   throw Error('직전 시험판 원본 검사 기록 불일치 · '+suite)
 }
}
export function planFor(c){
 const next=c.source
 if(next.preview!==false||next.previous||next.priorTrial?.localid!==source||!same(next.priorTrial.release,prior)||
   next.release.app!==prior.app||next.release.content!==prior.content||next.release.scope!=='all'||
   next.release.id===prior.id||next.localid===source)throw Error('P02 시험판 교체 대상 불일치')
 const {old,folder}=archivedRelease(source,next.environment,false)
 if(!same(old.release,prior)||!same(old.audit.grades,next.audit.grades)||!same(difference(old,next),['hints'])||
   old.files['material.json'].hash!==next.files['material.json'].hash)
  throw Error('자료, 음성, 배포 환경 또는 힌트 이외의 변경 확인 필요')
 oldReceipts(folder)
 const commit=next.release.commit
 const paths=['ops/verification','ops/first-release','tests','scripts','src','supabase']
 if(git('status','--porcelain','--untracked-files=all','--',...paths)||git('diff','--name-only',commit,'HEAD','--',...paths))
  throw Error('저장된 시험판과 검사 도구를 확인해 주세요.')
 if(!same(git('diff','--name-only',prior.commit,commit,'--','src').split('\n'),Object.keys(changes))||
    Object.entries(changes).some(([path,id])=>git('rev-parse',commit+':'+path)!==id))
  throw Error('검토한 P02 변경과 소스가 달라요.')
 if(suites.some(s=>['.log','.json'].some(ext=>existsSync(c.folder+'/'+s+ext))))
  throw Error('이미 시작된 전체 검사를 부분 검사로 대체할 수 없어요.')
 const diff=digest(JSON.stringify({changes,files:next.files,tests:git('rev-parse',commit+':tests'),selected}))
 return makePlan(source,c.localid,c.verification,['p02-trial'],diff,tools())
}
