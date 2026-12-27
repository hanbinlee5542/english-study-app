// Explicit first-release decisions. The underlying device observations stay
// immutable and are the only source used for future impact assessments.
import {isDeepStrictEqual as same} from 'node:util'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {candidate,receipts} from '../../scripts/beta-candidate.mjs'
import {evaluate} from '../../scripts/beta-eligibility.ts'
import {releaseReport,stagedPlan,testerAttempts} from '../../scripts/beta-first.ts'

export const acceptedBuild={
 candidate:'556be4773abc1c2c1092c081d66820ef24dbfdc525f0119316e1c1b3c588c9d9',
 archive:'c9dbb4d62a63df0008d2ab58f0bee86fe765d9b9e6960b9b5db987eb5363dc2b',
 base:'76be097cdc792660bf8715004367b2523d6ba02538d4144ef045a9f28b5251ad',
 review:'a96ccc6e0383b0b3576bfd6196f816e09ff2db371ee370b65268ba1db385f23d',
 verification:'a71f889d973260939b19595951f5fc2bf16f26e6233f912fa47be309038ad4fc'
}
export const voiceBuild={
 candidate:'5788f5391db53028f8c77db368729e76331f10313ddb2d6ee3d79e165c99f7fc',
 release:{"id":"d0f7141a09cbad6ce1995f54d8ecbd8dc1e8260a8342c58d1e0add806f499503","scope":"all","commit":"c4fd4800769a431cae73474bdb627428d42400c2","app":"v1.0.0","content":"2026.12.26.305"},
 base:'39ea847bea26ba6fc72890f070ccc42ee30cf5382aed9490c3509bd155595d8c',
 review:'eb3d68a9b9a60a4425a180e6957051f862532a8b64238c3525e1dd637209c11a',
 verification:'e8c2ea96c77611ae145956c107595137fe03a04fec3ea42aec067bf83f231f63',
 receipt:'ce7a2a8aa9c326d0e1ab0624eea162a8e1d8f395edbc79188fb895fea85e9cf7'
}
const android=['android-browser','android-installed']
const observed=["signIn","study","listening","retryMic","deniedMic","typedFallback","resume","offline"]
function matches(c,status){
 const {source:s,verification}=c
 if(s.localid===voiceBuild.candidate)return !s.previous&&s.preview===false&&
  same(s.release,voiceBuild.release)&&s.priorTrial?.localid===voiceBuild.base&&
  status.impact?.id===voiceBuild.review&&status.impact.from===voiceBuild.base&&
  same(status.impact.areas,['iphoneVoice'])&&verification===voiceBuild.verification
 return !s.previous&&s.preview===false&&s.localid===acceptedBuild.candidate&&
  s.release.app==='v1.0.0'&&s.release.id===acceptedBuild.archive&&s.priorTrial?.localid===acceptedBuild.base&&
  status.impact?.id===acceptedBuild.review&&status.impact.from===acceptedBuild.base&&
  same(status.impact.areas,['hints'])&&verification===acceptedBuild.verification
}

export function acceptance(c,data=receipts(c)){
 const {evidence,plan,live}=data
 const result=evaluate(c.source,evidence,plan,live)
 if(plan.kind!=='first'||live!==null||!matches(c,result)||result.automatic.length)return result
 const previous=evidence.review.history.devices
 const pending=result.hardware.join(', ')
 const voice=c.source.localid===voiceBuild.candidate
 const unchangedAndroid=name=>{
  const prior=previous[name]
  // An explicit hold or loss of an observation invalidates the waiver.
  return !Object.hasOwn(evidence.devices,name)&&prior?.model==='Galaxy S24+'&&prior.os==='Android 17'&&
   observed.every(k=>prior.items[k]?.candidate===acceptedBuild.base)&&
   same(result.impact.devices[name],{current:[],reused:observed,missing:['hints']})
 }
 if(voice){
  // The owner excluded changing a device permission, and chose to release
  // with a reproduced recognition error. Neither is an observed success.
  const name='iphone-installed',raw=evidence.devices[name],row=result.impact.devices[name]
  const reused=['study','listening','typedFallback','resume','hints']
  if(raw?.hash!==voiceBuild.receipt||raw.model!=='iPhone 15 Plus'||raw.os!=='iOS 27.2.1'||
    raw.retryMic!==false||raw.issue!=='aborted-after-permission'||Object.hasOwn(raw,'deniedMic')||
    !same(raw.excludedManual,['deniedMic'])||
    !same(row,{current:['signIn','silentMedia'],reused,missing:['retryMic','deniedMic']})||
    !reused.every(k=>previous[name]?.items[k]?.candidate===voiceBuild.base)||
    !same(result.impact.devices['iphone-browser'],{current:[],reused:['siteAccess','homeScreen'],missing:[]})||
    !same(result.impact.services,['external-mail','two-device-online'])||
    !android.every(unchangedAndroid)||result.external.length)return result
  row.manualExcluded=['deniedMic']
  row.acceptedFailure=['retryMic']
  row.missing=[]
  result.hardware=result.hardware.filter(k=>k!==name)
 }
 for(const name of android){
  if(!unchangedAndroid(name))continue
  const row=result.impact.devices[name]
  row.ownerWaived=['hints']
  row.missing=[]
  result.hardware=result.hardware.filter(k=>k!==name)
 }
 if(result.hardware.join(', ')!==pending){
  result.reasons=result.reasons.filter(x=>x!=='실기기 확인 대기 '+pending)
  if(result.hardware.length)result.reasons.push('실기기 확인 대기 '+result.hardware.join(', '))
  result.ready=!result.reasons.length&&!result.hardware.length&&!result.external.length
 }
 return result
}

const quote=s=>"'"+s.replaceAll("'","''")+"'"
const json=v=>quote(JSON.stringify(v))+'::jsonb'

// Generate SQL for review only. Refresh affects only this already-staged
// report. Publishing requires an exact, complete refresh and a new save.
export function decisionStatement(action,c,data=receipts(c)){
 const status=acceptance(c,data)
 if(!['refresh','publish'].includes(action)||!matches(c,status)||status.automatic.length||
    status.external.length||status.reasons.some(x=>!x.startsWith('실기기 확인 대기 ')))
  throw Error('지정한 첫 출시 후보와 모든 자동 검사·서비스 기록을 확인해 주세요.')
 const report=releaseReport(c.source,status)
 const publish=action==='publish'
 if(publish&&(!status.ready||report.blocks.length||status.hardware.length))throw Error('실기기 확인 대기')
 const change=publish?'live=trial':'report=report||'+json(report)
 const withoutMeta="(report-'beforeAttempts'-'quotaBlocked')"
 const condition=publish?
  `${withoutMeta}=${json(report)}
   and dayling_private.dayling_release_ready(trial,report,true)
   and ${testerAttempts}>(report->>'beforeAttempts')::bigint
   and exists(select from dayling_private.beta_people where kind='operator' and personal_id is not null and revoked_at is null)`:
  `${withoutMeta} is distinct from ${json(report)}
   and ${withoutMeta}-'impact'-'blocks'-'devices'=${json(report)}-'impact'-'blocks'-'devices'
   and dayling_private.dayling_release_ready(trial,${json(report)},false)`
 const detail=c.source.localid===voiceBuild.candidate?
  (publish?'v1.0.0 · 전 등급 정식 출시 · iPhone 음성 인식 오류는 입력으로 대체':
   'v1.0.0 · 갤럭시 힌트 재시험 면제 · iPhone 권한 변경 제외 · 음성 인식 오류 후속 수정'):
  (publish?'v1.0.0 · 전 등급 첫 정식 출시':'v1.0.0 · 갤럭시 영작 힌트 재시험 결정 반영')
 return `with changed as (
 update dayling_private.beta_settings set ${change},last_check=clock_timestamp()
 where singleton and live is null and trial=${json(c.source.release)}
  and report->>'candidateId'=${quote(c.source.localid)} and ${stagedPlan(false,report)}
  and not (report ?| array['paused','rollback','upcoming'])
  and dayling_private.dayling_release_ready(trial,report,false)
  and (report->>'beforeAttempts')::bigint>=0
  and coalesce(report->>'quotaBlocked','false')='false'
  and (select count(*) from dayling_private.beta_messages where requested>clock_timestamp()-interval '24 hours')<daily_messages
  and (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)<=max_friends
  and exists(select from dayling_private.beta_people where kind='trial' and revoked_at is null)
  and ${condition} returning singleton
)
insert into dayling_private.beta_events(action,detail)
select ${quote(publish?'publish':'trial')},${quote(detail)} from changed returning action,at_time`
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const action=process.argv[2]??'status'
 if(process.argv.length>3)throw Error('한 가지 작업만 선택해 주세요.')
 const c=candidate()
 if(action==='status'){
  const status=acceptance(c)
  console.log(JSON.stringify({...status,rows:undefined},null,2))
  if(!status.ready)process.exitCode=2
 }else console.log(decisionStatement(action,c))
}
