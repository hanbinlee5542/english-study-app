// One exact transition between two closed trials. Generate SQL locally for
// review. Neither generator connects to a service or has a publish mode.
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
import {evaluate,realChecks,suites} from '../../scripts/beta-eligibility.ts'
import {firstPlan} from '../../scripts/beta-policy.ts'
import {releaseReport,testerAttempts} from '../../scripts/beta-first.ts'
import {digest} from '../verification/scope.mjs'
import {omissions,verdict} from '../verification/proof.mjs'
import {policy,source,prior,keys} from './p02-proof.mjs'

const json=x=>"'"+JSON.stringify(x).replaceAll("'","''").replaceAll('$','\\u0024')+"'::jsonb"
export function trialReport(c,evidence,plan,checks){
 const target=c.source
 const status=evaluate(target,evidence,firstPlan,null)
 const {results,excluded}=checks.selected
 if(!checks.complete||!same(checks.selected.plan,plan)||!same(plan.required,keys)||
   plan.base!==source||plan.candidate!==target.localid||plan.verification!==c.verification||
   !same(plan.areas,['p02-trial'])||!verdict(plan,results)||!same(excluded,omissions(plan,results))||
   target.previous||!same(target.priorTrial,{localid:source,release:prior})||
   target.release.content!==prior.content||target.release.id===prior.id||
   status.impact?.from!==source||!same(status.impact.areas,['hints'])||
   !same(status.automatic,suites)||status.external.some(name=>name.endsWith('-https'))||
   status.reasons.some(x=>!['회귀 시험 대기 ','실기기 확인 대기 ','실제 서비스 확인 대기 '].some(k=>x.startsWith(k))))
  throw Error('P02 시험판, 두 실제 주소와 변경 범위 검사 결과를 확인해 주세요.')
 const report=releaseReport(target,status)
 report.blocks.push('시험 계정 전용 · 첫 출시 전체 검사 대기')
 return {...report,policy,selection:checks.selected}
}

const quota=`coalesce(report->>'quotaBlocked','false')='false'
  and not (report ?| array['paused','rollback','upcoming'])
  and (select count(*) from dayling_private.beta_messages where requested>clock_timestamp()-interval '24 hours')<daily_messages
  and (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)<=max_friends
  and (select count(*) from dayling_private.beta_people where kind='trial' and revoked_at is null)=1`
const meta=`(case when report ? 'quotaBlocked' then jsonb_build_object('quotaBlocked',report->'quotaBlocked') else '{}'::jsonb end)
   ||jsonb_build_object('beforeAttempts',${testerAttempts})`

// The existing guard keeps the original first release, rollback, live
// transition and later-update conditions. Only a staging predicate is added.
// Pin the entire non-personal review, including every individual result hash.
// Thus not even a second hint-only package can use this decision.
export function migration(report){
 const file=readFileSync('supabase/migrations/20261226012422_dayling_formal_release.sql','utf8').replaceAll('\r\n','\n')
 const start=file.indexOf('create function dayling_private.dayling_formal_guard()')
 const end=file.indexOf('create trigger dayling_formal_release',start)
 const rule='if not dayling_private.dayling_release_ready(new.trial,staged,false) then'
 if(digest(file)!=='f31b564d1bd282f90a45d6fe008ae34cdea8f7b01fee041a2ffef2ba1edc8407'||
   start<0||end<=start||file.split(rule).length!==2)throw Error('서버 원본 검사 규칙 불일치')
 const guard=file.slice(start,end).replace('create function','create or replace function')
 const target=json(report),old=json(prior)
 const permitted=`if not dayling_private.dayling_release_ready(new.trial,staged,false) and not coalesce((
   old.live is null and new.live is null and old.trial=${old}
   and old.report->>'candidateId'='${source}' and old.report->'services'=${json(realChecks)}
   and dayling_private.dayling_release_ready(old.trial,old.report,false)
   and new.trial=staged->'release' and staged->'grades'=old.report->'grades'
   and staged->>'policy'='${policy}' and staged->'automatic'='[]'::jsonb
   and staged->'impact'->'areas'='["hints"]'::jsonb and staged->'impact'->>'from'='${source}'
   and dayling_private.dayling_impact_ready(staged)
   and ${quota.replaceAll(/\b(report|daily_messages|max_friends)\b/g,'old.$1')}
   and new.report=(${target}||${meta.replaceAll(/\breport\b/g,'old.report')})
  ),false) then`
 return `-- This changes only the trial transition. The publishing predicate still requires all eight suites.
do $precondition$
begin
 if not exists (select from pg_proc where oid='dayling_private.dayling_formal_guard()'::regprocedure
    and not prosecdef and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')='6f026692988eff6d2384e1de8bc3a76996cf681ede742786e26bcf0681b2a07f')
  or not exists (select from pg_proc where oid='dayling_private.dayling_release_ready(jsonb,jsonb,boolean)'::regprocedure
    and not prosecdef and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')='30abe0fbc585ec7d625dec7b5da87feb38f5d7e1036b7f4aff5d01a3b156363f')
  or not exists (select from pg_proc where oid='dayling_private.dayling_impact_ready(jsonb)'::regprocedure
    and not prosecdef and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')='02388e07dc15ccf709b67cfc63d91e25a903b1b2249ba82077e4722565e0bcfb')
 then raise exception 'Unexpected staging rules'; end if;
end $precondition$;
${guard.replace(rule,()=>permitted)}`
}

export function stage(report){
 return `with changed as (
 update dayling_private.beta_settings set trial=${json(report.release)},
  report=${json(report)}||${meta}, last_check=clock_timestamp()
 where singleton and live is null and trial=${json(prior)} and report->>'candidateId'='${source}'
  and ${quota}
 returning singleton
)
insert into dayling_private.beta_events(action,detail)
select 'trial','v1.0.0 · P02 자동 힌트 수정 · 지정 계정 전용' from changed returning action,at_time;`
}
