import {evaluate,suites,realChecks,releasePolicy,phones,type Candidate} from './beta-eligibility.ts'
import {casesFor,safariEntry,type DeviceCase} from './beta-impact.ts'
import {checkCounts,firstPlan,initialVersion} from './beta-policy.ts'
import {priorTrialFor,type PriorTrial} from './beta-previous.ts'
import {releaseShape,sameRelease} from '../src/beta/release.ts'

// First rollout only. The generated statement has no credentials and makes
// no network calls. A project operator applies it to the designated database.
// The event and release change succeed together, or both affect zero rows.
const text=(s:string)=>"'"+s.replaceAll("'","''")+"'"
const json=(v:unknown)=>text(JSON.stringify(v))+'::jsonb'
export const labels:Record<string,string>={
 'external-mail':'지정한 외부 메일의 수신과 인증',
 'invited-study':'시험 계정의 학습과 실제 저장',
 'two-device-online':'PC와 휴대폰의 양방향 온라인 동기화',
 'operator':'운영자 로그인과 초대 관리',
 'free-tier':'무료 발신과 이용 한도 확인'
}
export const deviceNames:Record<string,string>={
 'iphone-browser':'iPhone Safari (접속·설치)','iphone-installed':'iPhone 홈 화면 앱',
 'android-browser':'Android Chrome','android-installed':'Android 홈 화면 앱'
}
const caseLabels:Record<DeviceCase,string>={
 siteAccess:'시험 주소 접속',homeScreen:'홈 화면 설치·실행',
 signIn:'로그인',study:'학습',listening:'듣기',retryMic:'음성 인식 재시도',deniedMic:'권한 거부',
 typedFallback:'대체 입력',resume:'잠금 복귀',offline:'휴대폰 오프라인 재실행',hints:'영작 힌트',silentMedia:'무음 중 재생'
}
const reasons={access:'접근 권한 이상',save:'학습 기록 저장 이상',startup:'학습 시작 오류',security:'보안 문제'}
export const testerAttempts=`(select count(*) from dayling_private.beta_people p join dayling_private.dayling_documents d
    on d.owner=p.personal_id where p.kind='trial' and p.revoked_at is null and d.doc_key like 'attempts/%')`
// The old build must stay identifiable for a same-scope repair even
// while both URLs are closed. A paused release is never a rollback target.
export function pauseFields(candidate:Candidate,note:string,security:boolean){
 const paused={candidateId:candidate.localid,release:candidate.release,security}
 return `live=null,trial=null,report=(report-'candidateId'-'upcoming'-'beforeAttempts'-'rollback')||${json({paused,blocks:[note+' 점검 중']})}`
}
// Only an aggregate, de-identified checklist goes to the operator screen.
// Individual devices, account addresses and raw evidence stay outside SQL.
export function releaseReport(c:Candidate,status:ReturnType<typeof evaluate>){
 const blocks=status.external.map(k=>labels[k]??k)
 const {impact}=status
 if(impact){
  for(const name of status.hardware){
   const checks=impact.devices[name].missing
   const label=checks.length===casesFor(name).length?(name==='iphone-browser'?'접속과 설치 확인 대기':'종합 확인 대기'):
    checks.map(k=>caseLabels[k]).join(', ')+(checks.length===1?'만 확인':' 확인')
   blocks.push(deviceNames[name]+' · '+label)
  }
 }else if(status.hardware.length){
  blocks.push('휴대폰 종합 시험 '+(phones.length-status.hardware.length)+' / '+phones.length+' · '+
   status.hardware.map(k=>deviceNames[k]).join(', '))
 }
 return {
  candidate:c.release.app,candidateId:c.localid,release:c.release,packageId:c.release.id,policy:releasePolicy,
  grades:status.rows.map(({name,complete,total,pending,changed,excluded,aliasOpen})=>
   ({name,complete,total,pending,changed,excluded,aliasOpen})),
  blocks,deviceChecks:impact?'impact':'full',deferred:[],...(impact?{impact}:{}),
  ...(!impact?{safariEntry:status.hardware.includes('iphone-browser')?[]:[...safariEntry]}:{}),
  automatic:suites.filter(s=>!status.automatic.includes(s)),
  services:realChecks.filter(s=>!status.external.includes(s)).map(s=>
    s==='two-device-online'&&status.simulation?.sync==='two-clients'?'two-client-online':s),
  devices:phones.filter(s=>!(status.unobserved??status.hardware).includes(s)),
  ...(status.simulation?{simulation:status.simulation}:{})
 }
}
// A later pass may fill pending cases. Changing the source edition or
// impact analysis requires refreshing the staged report first.
export function stagedPlan(upcoming:boolean,report:ReturnType<typeof releaseReport>){
 const field=upcoming?"report->'upcoming'":"report"
 const expected=report.impact
 return field+"->>'policy'="+text(releasePolicy)+" and "+field+"->>'deviceChecks'="+text(report.deviceChecks)+
   (report.simulation?" and ("+field+"->'simulation') - 'sync' = "+json(report.simulation)+" - 'sync'":" and not ("+field+" ? 'simulation')")+
   (expected?" and "+field+"->'impact'->>'id'="+text(expected.id):" and ("+field+"->'impact') is null")
}
export type Step='trial'|'replace-trial'|'publish'|keyof typeof reasons
export function firstStatement(action:Step,c:Candidate & {priorTrial?:PriorTrial},evidence:unknown,prior?:Pick<Candidate,'release'|'localid'|'preview'>){
 const {localid,release}=c
 if(!/^[0-9a-f]{64}$/.test(localid)||c.preview!==false||!releaseShape(release)||release.scope!=='all'||release.app!==initialVersion)
  throw Error('첫 배포 후보를 확인해 주세요.')
 if(action!=='replace-trial'&&prior)throw Error('교체 전용 명령을 사용해 주세요.')
 const {app,id,scope,commit,content}=release
 const target=json({app,id,scope,commit,content})
 const event=(change:string,guard:string,name:string,note:string)=>`with changed as (
 update dayling_private.beta_settings set ${change}, last_check=clock_timestamp()
 where singleton and ${guard} returning singleton
)
insert into dayling_private.beta_events(action,detail)
select ${text(name)},${text(app+' · '+note)} from changed returning action,at_time`
 if(Object.hasOwn(reasons,action)){
  const note=reasons[action as keyof typeof reasons]
  // Do not depend on working credentials, quota or receipts to close a release.
  return event(pauseFields(c,note,action==='security'),
   `live=${target} and report->>'candidateId'=${text(localid)}`,'pause',note)
 }
 const status=evaluate(c,evidence,firstPlan,null)
 if(status.automatic.length||status.external.some(name=>name.endsWith('-https'))||
    checkCounts(c.audit.grades,'all').issues.length)
  throw Error('후보와 공통 시험 결과를 먼저 확인해 주세요.')
 const guards=`live is null and not (report ? 'paused')
  and coalesce(report->>'quotaBlocked','false')='false'
  and (select count(*) from dayling_private.beta_messages where requested>clock_timestamp()-interval '24 hours')<daily_messages
  and (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)<=max_friends`
 const report=releaseReport(c,status)
 if(action==='trial'||action==='replace-trial'){
  const same=`trial=${target} and report->>'candidateId'=${text(localid)}`
  let guard=c.priorTrial?same:`trial is null or (${same})`
  let note='지정 계정 시험 준비'
  if(action==='replace-trial'){
   if(!prior||prior.preview!==false||!c.priorTrial||prior.localid===localid||
    prior.localid!==c.priorTrial.localid||!releaseShape(c.priorTrial.release)||
    !sameRelease(priorTrialFor(prior,release).release,c.priorTrial.release))throw Error('교체할 시험판을 포함해 다시 빌드해 주세요.')
   guard=`trial=${json(prior.release)} and report->>'candidateId'=${text(prior.localid)}`
   note='지정 계정 시험판 교체 · 기존 '+prior.release.app
  }
  // Keep a stable baseline while refreshing pending checks. A previous
  // version's answers alone cannot authorize the replacement.
  return event(`trial=${target},report=(case when report ? 'quotaBlocked' then jsonb_build_object('quotaBlocked',report->'quotaBlocked') else '{}'::jsonb end)||${json(report)}||
  jsonb_build_object('beforeAttempts',case when ${same} and report ? 'beforeAttempts'
    then (report->>'beforeAttempts')::bigint else ${testerAttempts} end)`,`${guards}
  and (${guard})
  and exists(select from dayling_private.beta_people where kind='trial' and revoked_at is null)`,
  'trial',note)
 }
 if(action!=='publish'||!status.ready)throw Error('개방 조건 미충족')
 return event(`live=trial,report=report||${json(report)}`,`${guards}
  and trial=${target} and report->>'candidateId'=${text(localid)}
  and ${stagedPlan(false,report)}
  and report->>'packageId'=${text(id)}
  and exists(select from dayling_private.beta_people where kind='trial' and revoked_at is null)
  and exists(select from dayling_private.beta_people where kind='operator' and personal_id is not null and revoked_at is null)
  and ${testerAttempts}>(report->>'beforeAttempts')::bigint`,'publish','전 등급 첫 정식 출시')
}
