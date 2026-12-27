// Generates one guarded operation for a later, already live app. No DB client.
import {releaseShape} from '../../src/beta/release.ts'
import {previousPlan} from '../../scripts/beta-previous.ts'
import {checkCounts,initialVersion} from '../../scripts/beta-policy.ts'
import {deviceDecision} from '../../scripts/beta-impact.ts'
import {suites} from '../../scripts/beta-eligibility.ts'
import {releaseReport,testerAttempts} from '../../scripts/beta-first.ts'
import {isDeepStrictEqual} from 'node:util'
import {policy,verdict,omissions} from './proof.mjs'
import {policyId} from './scope.mjs'
import {verificationId} from '../../scripts/beta-verification.ts'
const quote=s=>"'"+s.replaceAll("'","''")+"'"
const json=x=>quote(JSON.stringify(x))+'::jsonb'

export function focusedReport(source,evidence,record){
 const {previous,release,localid}=source
 if(!previous||source.preview!==false||source.priorTrial||release.app===initialVersion||!releaseShape(release)||
    source.audit.scope!=='all'||!record.complete)throw Error('정식 출시 후 검증한 변경만 적용할 수 있어요.')
 const {plan}=previousPlan(previous.release,release,previous.plan)
 if(previous.release.app.split('.')[0]!==release.app.split('.')[0]||plan.change==='structural'||
    plan.kind==='hotfix'&&plan.reason!=='incorrect-answer')throw Error('전체 검사 대상이에요.')
 const {plan:p,results}=record.selected
 if(p.candidate!==localid||p.base!==previous.localid||p.tools!==policyId()||p.verification!==verificationId()||
    !verdict(p,results)||!isDeepStrictEqual(record.selected.excluded,omissions(p,results)))
  throw Error('판본과 선택 검사 결과가 일치하지 않아요.')
 const {rows,issues}=checkCounts(source.audit.grades,'all')
 const decision=deviceDecision(source,evidence,'focused')
 const {external,impact}=decision
 if(issues.length||!impact||impact.from!==previous.localid||external.some(n=>n.endsWith('-https')))
  throw Error('내용·이전 판본·두 주소의 확인이 필요해요.')
 // All complete suites are marked absent. Only the named checks are counted.
 const report=releaseReport(source,{rows,...decision,automatic:[...suites]})
 return {...report,kind:plan.kind,securityFix:false,policy,selection:record.selected}
}
export function statement(action,source,evidence,record){
 if(action!=='trial'&&action!=='publish')throw Error('대상 작업 오류')
 const report=focusedReport(source,evidence,record)
 const {previous,release,localid}=source
 const base=json(previous.release),target=json(release),id=quote(localid)
 const title=report.kind==='hotfix'?'오답 교정':'정식판 업데이트'
 const guard=`live=${base} and report->>'candidateId'=${quote(previous.localid)}
  and not (report ? 'paused') and coalesce(report->>'quotaBlocked','false')='false'
  and (select count(*) from dayling_private.beta_messages where requested>clock_timestamp()-interval '24 hours')<daily_messages
  and (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)<=max_friends
  and exists(select from dayling_private.beta_people where kind='trial' and revoked_at is null)`
 const same=`trial=${target} and report->'upcoming'->>'candidateId'=${id}`
 let set,condition
 if(action==='trial'){
  set=`trial=${target},report=report||jsonb_build_object('upcoming',${json({...report,title})}||
   jsonb_build_object('beforeAttempts',case when ${same}
    then (report->'upcoming'->>'beforeAttempts')::bigint else ${testerAttempts} end))`
  condition=`((trial=live or trial is null) and not (report ? 'upcoming') or (${same}))`
 }else{
  if(report.blocks.length)throw Error('실제 서비스 또는 실기기 근거가 남았어요.')
  set=`live=trial,report=${json(report)}||jsonb_build_object('rollback',report-'quotaBlocked'-'upcoming'-'rollback')||
   case when report ? 'quotaBlocked' then jsonb_build_object('quotaBlocked',report->'quotaBlocked') else '{}'::jsonb end`
  condition=`${same}
  and report->'upcoming'->>'policy'=${quote(policy)}
  and report->'upcoming'->'impact'->>'id'=${quote(report.impact.id)}
  and report->'upcoming'->'selection'=${json(report.selection)}
  and ${testerAttempts}>(report->'upcoming'->>'beforeAttempts')::bigint
  and exists(select from dayling_private.beta_people where kind='operator' and personal_id is not null and revoked_at is null)`
 }
 return `with changed as (
 update dayling_private.beta_settings set ${set},last_check=clock_timestamp()
 where singleton and ${guard}
  and ${condition} returning singleton
)
insert into dayling_private.beta_events(action,detail)
select ${quote(action)},${quote(release.app+' · '+title+(action==='trial'?' 시험':''))} from changed returning action,at_time`
}
