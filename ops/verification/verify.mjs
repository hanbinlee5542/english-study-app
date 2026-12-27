// Entry point for the next update. Never run the first rollout from here.
import {execFileSync} from 'node:child_process'
import {writeFileSync,existsSync} from 'node:fs'
import {suites} from '../../scripts/beta-eligibility.ts'
import {deviceDecision} from '../../scripts/beta-impact.ts'
import {candidate,receipts,decision} from '../../scripts/beta-candidate.mjs'
import {acceptance} from '../first-release/decision.mjs'
import {assess,review,begin,finish} from './proof.mjs'
import {migration} from './server.mjs'
import {statement} from './update.mjs'
import {buildPreview,execute,scopeDir,receipt} from './jobs.mjs'
import {policyId,weeklyKey} from './scope.mjs'

const [, ,action='status',option]=process.argv
const weekly=option==='--weekly'
if(process.argv.length>4||option!==undefined&&(!weekly||!['status','run'].includes(action))||
   !['status','run','trial','publish','migration'].includes(action))throw Error('검사 명령을 확인해 주세요.')
function cleanTools(){
 const git=(...args)=>execFileSync('git',args,{windowsHide:true,encoding:'utf8'}).trim()
 if(git('status','--porcelain','--untracked-files=all','--','ops/verification')||
    !git('ls-files','--','ops/verification/verify.mjs'))throw Error('변경 범위 판정 도구를 먼저 고정해 주세요.')
}
const output=v=>console.log(JSON.stringify(v,null,2))
function summary(c,p){
 const report=describe(c,p)
 if(!p.first&&p.mode!=='docs'){
  const rows=report.selected.map(key=>{
   const r=report.passed.find(x=>x.key===key)
   const label=r?'통과 '+r.tests+'건':report.failed.includes(key)?'실패 또는 손상':'미실행'
   return '| '+key+' | '+(r?.listed??(r?r.tests:'미집계'))+' | '+label+' |'
  })
  const delta=report.material
  const md=['# '+(p.mode==='focused'?'선택':'전체')+' 검사 현황','',
   report.summary+(p.mode==='focused'?' · 개별 시험 '+report.actualTests+'건 통과':''),
   report.automaticComplete?'자동 검사 완료':'자동 검사 보류 · 결과 누락과 완료 기록을 확인한다.',
   '','기준 '+report.base+' · 대상 '+report.candidate,'',
   '선정 이유 · '+report.reason,'영향 범위 · '+(report.areas.join(', ')||'전체'),
   ...(delta?['','바뀐 학습 항목 '+delta.items.length+'개 · 연결된 사용처 '+delta.linked.length+'개 · 바뀐 음성 '+delta.audio.length+'개',
     '세부 항목은 선택 검사 계획 파일에서 확인한다.']:[]),
   '','| 항목 | 실행 대상 건수 | 실행 결과 |','|---|---:|---|',...rows,
   '','## 전체 묶음별 제외 사유','',
   ...(report.excluded.length?report.excluded.map(r=>'- '+r.suite+' · '+r.reason):['전체 묶음이 대상이다.']),
   '','실제 서비스 대기 '+report.servicesWaiting.length+'개.',
   report.simulation?'일반 업데이트의 기기 요건을 자동·모의 검사로 충족했다. 실제 기기 관찰은 별도로 표시한다.':'실기기 확인은 환경별 기록을 따른다.',
   ...(report.simulation?.sync==='two-clients'?['서로 다른 두 클라이언트와 실제 서버의 양방향 동기화를 확인했다. 휴대폰 동작은 모의 검사다.']:[]),'']
  writeFileSync(c.folder+'/focused-status.md',md.join('\n'))
 }
 output(report)
}
function describe(c,p){
 const status=p.first?acceptance(c):decision(c)
 const common={candidate:c.localid,version:c.release.app,verification:c.verification,base:c.source.previous?.localid,
  mode:p.mode,reason:p.why,areas:p.areas,files:p.entries,material:p.delta,servicesWaiting:status.external,
  deviceChecks:status.impact?.devices??status.hardware,simulation:status.simulation}
 if(p.mode==='docs')return {...common,selected:[],passed:[],failed:[],pending:[],
   excluded:suites.map(suite=>({suite,reason:'앱 파일 변경 없음'})),summary:'문서만 확인',automaticComplete:false,ready:false}
 if(p.mode!=='focused'){
  const {automatic}=receipts(c).evidence
  const passed=suites.filter(key=>!status.automatic.includes(key)).map(key=>({key,tests:automatic[key].tests}))
  const failed=status.automatic.filter(key=>['.json','.log'].some(ext=>existsSync(c.folder+'/'+key+ext)))
  return {...common,selected:suites,passed,failed,pending:status.automatic.filter(key=>!failed.includes(key)),excluded:[],
   automaticComplete:!status.automatic.length,
   summary:'전체 '+suites.length+'묶음 중 '+passed.length+'묶음 통과',
   remainingSuites:status.automatic,ready:status.ready}
 }
 const r=review(c.folder,p.plan)
 const checked=deviceDecision(c.source,receipts(c).evidence,r.complete?'focused':undefined)
 return {...common,servicesWaiting:checked.external,simulation:checked.simulation,
  selected:p.plan.required,passed:r.selected.results,actualTests:r.tests,failed:r.failed,
  pending:r.pending,excluded:r.selected.excluded,summary:'대상 '+p.plan.required.length+'개 중 '+r.selected.results.length+'개 통과',
  automaticComplete:r.complete,ready:r.complete&&!checked.external.length&&!checked.hardware.length&&!!checked.impact}
}
function verify(){
 const c=candidate(),p=assess(c,weekly)
 if(action==='status'){summary(c,p);return}
 if(p.first){
  if(action!=='run')throw Error('첫 정식 출시는 기존 전체 검사와 발행 절차만 지원해요.')
  output(describe(c,p))
  if(p.mode!=='covered')process.exitCode=2
  return
 }
 cleanTools()
 if(action==='migration'){console.log(migration());return}
 if(p.mode!=='focused'){
  if(action!=='run')throw Error('선택 검사 대상이 아니에요. 기존 전체 검사 결과와 전환 절차를 사용해 주세요.')
  if(p.mode==='full'){
   // No user input reaches the shell. No scheduling or background runners.
   const todo=decision(c).automatic
   if(!todo.length||todo.some(k=>!suites.includes(k)))throw Error('전체 검사 대상을 다시 확인해 주세요.')
   const cmd=(process.platform==='win32'?'pnpm.cmd':'pnpm')+' run beta:verify '+todo.join(' ')
   execFileSync(process.platform==='win32'?'cmd.exe':'/bin/sh',
    process.platform==='win32'?['/d','/s','/c',cmd]:['-c',cmd],{stdio:'inherit',windowsHide:true})
   const next=candidate()
   if(next.localid!==c.localid||next.verification!==c.verification||
     assess(next).mode!=='covered')throw Error('전체 재검사 결과를 확인해 주세요.')
   if(weekly)writeFileSync(c.folder+'/weekly.json',JSON.stringify({candidate:c.localid,verification:c.verification,week:weeklyKey(new Date())}))
   summary(next,assess(next))
  }else summary(c,p)
  return
 }
 const stable=()=>{
  const latest=candidate(),again=assess(latest,weekly)
  if(latest.localid!==c.localid||again.plan?.id!==p.plan.id||policyId()!==p.plan.tools)
   throw Error('검사 중 판본 또는 필요한 범위가 바뀌었어요.')
 }
 if(action==='run'){
  if(!review(c.folder,p.plan).complete){
   begin(c.folder,p.plan)
   writeFileSync(scopeDir(c.folder,p.plan.id)+'/plan.json',JSON.stringify(p,null,2)+'\n')
   const todo=p.plan.required.filter(key=>!receipt(c.folder,p.plan,key))
   try{
    buildPreview(todo)
    for(const key of todo)execute(c.folder,p.plan,key)
   }catch(error){
    stable()
    summary(c,p)
    throw error
   }
   stable()
   finish(c.folder,p.plan)
  }
  summary(c,p)
  return
 }
 stable()
 console.log(statement(action,c.source,receipts(c).evidence,review(c.folder,p.plan)))
}
verify()
