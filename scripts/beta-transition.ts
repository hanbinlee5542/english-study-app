import {evaluate,type Candidate} from './beta-eligibility.ts'
import {checkCounts} from './beta-policy.ts'
import {previousPlan,type Previous} from './beta-previous.ts'
import {deviceNames,labels,pauseFields,testerAttempts} from './beta-first.ts'

type Update=Candidate&{previous?:Previous}
const quote=(value:string)=>"'"+value.replaceAll("'","''")+"'"
const json=(value:unknown)=>quote(JSON.stringify(value))+'::jsonb'
const changes={'security':'보안','lost-progress':'기록 유실','blocked-study':'학습 장애','incorrect-answer':'오답 교정'}

// Print one conditional statement. The current and trial versions, quota
// checks, saved fallback and audit event change in the same transaction.
// The server only changes the selected catalog, never a learner's records.
export function transitionStatement(action:string,c:Update,evidence:unknown){
 const {previous,localid,release}=c
 if(c.preview!==false||!previous||![localid,previous.localid].every(s=>/^[a-f0-9]{64}$/.test(s))||
    previous.localid===localid)throw Error('이전 판본을 포함한 업데이트 후보가 필요해요.')
 const {plan,live}=previousPlan(previous.release,release,previous.plan)
 const target=json(release),old=json(previous.release)
 const running=`live=${old} and report->>'candidateId'=${quote(previous.localid)} and not (report ? 'paused')`
 // Only a matching repair may be staged against a stopped release.
 // Never accept an expansion, a different base or a stale first rollout.
 const repair=plan.kind==='hotfix'?`live is null and report->'paused'->'release'=${old}
   and report->'paused'->>'candidateId'=${quote(previous.localid)}
   and (report->'paused'->>'security'='false' or ${plan.reason==='security'})`:'false'
 const before=`((${running}) or (${repair}))`
 const current=`live=${target} and report->>'candidateId'=${quote(localid)}`
 const title=plan.kind==='expand'?'B1~C2 일괄 개방':changes[plan.reason]+' 긴급 수정'
 function change(fields:string,where:string,name:string,note:string){
  return `with changed as (
 update dayling_private.beta_settings set ${fields}, last_check=clock_timestamp()
 where singleton and ${where} returning singleton
)
insert into dayling_private.beta_events(action,detail)
select ${quote(name)},${quote(release.app+' · '+note)} from changed returning action,at_time`
 }
 // Never let missing proof or exhausted quotas prevent containment.
 if(action==='pause'||action==='pause-security'){
  const note=action==='pause-security'?'보안 문제':'업데이트'
  return change(pauseFields(c,note,action==='pause-security'),current,'pause',note+' 점검을 위해 중지')
 }
 if(action==='rollback'){
  if(plan.kind==='hotfix'&&plan.reason==='security')throw Error('보안 수정 이전으로 복구할 수 없어요. 접근을 중지하고 수정해 주세요.')
  return change(`live=${old},trial=${old},report=(report->'rollback')||
   case when report ? 'quotaBlocked' then jsonb_build_object('quotaBlocked',report->'quotaBlocked') else '{}'::jsonb end`,
   `${current} and trial=live and not (report ? 'upcoming')
    and report->'rollback'->>'candidateId'=${quote(previous.localid)}`,'rollback','직전 판본 '+previous.release.app+' 복구')
 }
 if(action==='cancel-trial'){
  return change(`trial=live,report=report-'upcoming'`,
   `${before} and trial=${target} and report->'upcoming'->>'candidateId'=${quote(localid)}`,'rollback','시험 전환 취소')
 }
 const status=evaluate(c,evidence,plan,live)
 if(status.automatic.length||status.external.some(s=>s.endsWith('-https'))||
    checkCounts(c.audit.grades,release.scope).issues.length)throw Error('공통 시험과 실제 주소 확인이 필요해요.')
 const guard=`${before}
  and coalesce(report->>'quotaBlocked','false')='false'
  and (select count(*) from dayling_private.beta_messages where requested>clock_timestamp()-interval '24 hours')<daily_messages
  and (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)<=max_friends
  and exists(select from dayling_private.beta_people where kind='trial' and revoked_at is null)`
 const blocks=[...status.external.map(s=>labels[s]??s),...status.hardware.map(s=>deviceNames[s])]
 const report={candidate:release.app,candidateId:localid,grades:status.rows.map(({name,complete,total,changed})=>({name,complete,total,changed})),
  blocks,deviceChecks:'full',deferred:[]}
 if(action==='trial'){
  const same=`trial=${target} and report->'upcoming'->>'candidateId'=${quote(localid)}`
  return change(`trial=${target},report=report||jsonb_build_object('upcoming',${json({...report,title})}||
   jsonb_build_object('beforeAttempts',case when ${same} then (report->'upcoming'->>'beforeAttempts')::bigint else ${testerAttempts} end))`,
   `${guard} and ((trial is not distinct from live or trial is null) and not (report ? 'upcoming') or (${same}))`,
   'trial',title+' 시험')
 }
 if(action!=='publish'||!status.ready)throw Error('업데이트 개방 조건 미충족')
 return change(`live=trial,report=(report-'upcoming'-'rollback'-'paused')||${json(report)}||
   case when live is null then '{}'::jsonb else jsonb_build_object('rollback',report-'quotaBlocked'-'upcoming'-'rollback') end`,
   `${guard} and trial=${target} and report->'upcoming'->>'candidateId'=${quote(localid)}
   and ${testerAttempts}>(report->'upcoming'->>'beforeAttempts')::bigint
   and exists(select from dayling_private.beta_people where kind='operator' and personal_id is not null and revoked_at is null)`,
   'publish',title)
}
