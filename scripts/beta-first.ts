import {evaluate,type Candidate} from './beta-eligibility.ts'
import {checkCounts} from './beta-policy.ts'
import {priorTrialFor,type PriorTrial} from './beta-previous.ts'
import {releaseShape,sameRelease} from '../src/beta/release.ts'

// First rollout only. The generated statement has no credentials and makes
// no network calls. A project operator applies it to the designated database.
// The event and release change succeed together, or both affect zero rows.
const plan={kind:'first',scope:'intro'}
const text=(s:string)=>"'"+s.replaceAll("'","''")+"'"
const json=(v:unknown)=>text(JSON.stringify(v))+'::jsonb'
export const labels:Record<string,string>={
 'external-mail':'지정한 외부 메일의 수신과 인증',
 'invited-study':'시험 계정의 학습과 실제 저장',
 'two-device-sync':'PC와 휴대폰의 오프라인 기록 병합',
 'two-device-online':'PC와 휴대폰의 양방향 온라인 동기화',
 'operator':'운영자 로그인과 초대 관리',
 'free-tier':'무료 발신과 이용 한도 확인'
}
export const deviceNames:Record<string,string>={
 'iphone-browser':'iPhone Safari','iphone-installed':'iPhone 홈 화면 앱',
 'android-browser':'Android Chrome','android-installed':'Android 홈 화면 앱'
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
export type Step='trial'|'replace-trial'|'publish'|keyof typeof reasons
export function firstStatement(action:Step,c:Candidate & {priorTrial?:PriorTrial},evidence:unknown,prior?:Pick<Candidate,'release'|'localid'|'preview'>){
 const {localid,release}=c
 if(!/^[0-9a-f]{64}$/.test(localid)||c.preview!==false||!releaseShape(release)||release.scope!=='intro')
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
 const status=evaluate(c,evidence,plan,null)
 if(status.automatic.length||status.external.some(name=>name.endsWith('-https'))||
    checkCounts(c.audit.grades,'intro').issues.length)
  throw Error('후보와 공통 시험 결과를 먼저 확인해 주세요.')
 const guards=`live is null and not (report ? 'paused')
  and coalesce(report->>'quotaBlocked','false')='false'
  and (select count(*) from dayling_private.beta_messages where requested>clock_timestamp()-interval '24 hours')<daily_messages
  and (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)<=max_friends`
 const blocks=status.external.map(k=>labels[k])
 const mode=status.onlineOnly?'online':'full'
 if(status.hardware.length){
  const count=Object.keys(deviceNames).length
  const label=status.onlineOnly?'휴대폰 온라인 확인':'휴대폰 설치 전후 확인'
  blocks.push(label+' '+(count-status.hardware.length)+' / '+count+' · '+status.hardware.map(k=>deviceNames[k]).join(', '))
 }
 const report={candidate:app,candidateId:localid,grades:status.rows.map(({name,complete,total,changed})=>({name,complete,total,changed})),blocks,
  deviceChecks:mode,deferred:status.deferred}
 if(action==='trial'||action==='replace-trial'){
  const same=`trial=${target} and report->>'candidateId'=${text(localid)}`
  let guard=`trial is null or (${same})`
  let note='지정 계정 시험 준비'
  if(action==='replace-trial'){
   if(!prior||prior.preview!==false||!c.priorTrial||prior.localid===localid||
    prior.localid!==c.priorTrial.localid||!releaseShape(c.priorTrial.release)||
    !sameRelease(priorTrialFor(prior,release).release,c.priorTrial.release))throw Error('교체할 초급 시험판을 포함해 다시 빌드해 주세요.')
   guard=`trial=${json(prior.release)} and report->>'candidateId'=${text(prior.localid)}`
   note='지정 계정 시험판 교체 · 기존 '+prior.release.app
  }
  // Keep a stable baseline while refreshing pending checks. A previous
  // version's answers alone cannot authorize the replacement.
  return event(`trial=${target},report=(report-'upcoming'-'rollback')||${json(report)}||
  jsonb_build_object('beforeAttempts',case when ${same} and report ? 'beforeAttempts'
    then (report->>'beforeAttempts')::bigint else ${testerAttempts} end)`,`${guards}
  and (${guard})
  and exists(select from dayling_private.beta_people where kind='trial' and revoked_at is null)`,
  'trial',note)
 }
 if(action!=='publish'||!status.ready)throw Error('개방 조건 미충족')
 return event(`live=trial,report=report||${json(report)}`,`${guards}
  and trial=${target} and report->>'candidateId'=${text(localid)}
  and coalesce(report->>'deviceChecks','full')=${text(mode)}
  and exists(select from dayling_private.beta_people where kind='operator' and personal_id is not null and revoked_at is null)
  and ${testerAttempts}>(report->>'beforeAttempts')::bigint`,'publish','첫 배포 필수 시험 통과')
}
