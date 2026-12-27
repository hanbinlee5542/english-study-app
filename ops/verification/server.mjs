// This emits a migration for review after the first launch. It never connects
// to a server. The existing first-launch gate is unchanged during this run.
import {readFileSync} from 'node:fs'
import {profiles,jobs} from './jobs.mjs'
import {policy} from './proof.mjs'
import {digest,policyId} from './scope.mjs'
import {suites} from '../../scripts/beta-eligibility.ts'
import {verificationId} from '../../scripts/beta-verification.ts'

const json=x=>"'"+JSON.stringify(x).replaceAll("'","''")+"'::jsonb"
function eligibility(){
 // Keep the v3 catalog, package, HTTPS, service and impact checks. Only a
 // complete update plan can replace the physical-device condition.
 // Any change to that migration requires review before generating the next one.
 const src=readFileSync('supabase/migrations/20261226054308_dayling_impact_review.sql','utf8').replaceAll('\r\n','\n')
 if(digest(src)!=='c88ad75050bb3f890e8558982218a610c14825461622888337f554f317c17d81')throw Error('기존 판정 기준을 다시 대조해 주세요.')
 const begin=src.indexOf('create or replace function dayling_private.dayling_release_ready(')
 const base=src.slice(begin,src.indexOf('-- Even a complete',begin))
 const full="proof->'automatic'="+json(suites)
 const phones="proof->'devices'='[\"iphone-browser\",\"iphone-installed\",\"android-browser\",\"android-installed\"]'::jsonb"
 if(!base.includes(full)||!base.includes(phones))throw Error('기존 자동 검사 목록이 달라요.')
 return base.replace("proof->>'policy'='dayling-all-v3' and proof->'release'=r","proof->'release'=r")
  .replace(full,"((proof->>'policy'='dayling-all-v3' and not (proof ? 'selection') and "+full+") or dayling_private.dayling_focused_ready(proof))")
  .replace('services constant jsonb','services jsonb')
  .replace(' item jsonb;\nbegin',()=>` item jsonb;
 sim jsonb:=proof->'simulation';
begin
 if proof ? 'simulation' then
  if (proof->>'kind'='update' and proof->'securityFix'='false'::jsonb and proof->>'deviceChecks'='impact'
    and sim->>'policy'='routine-v1' and sim->>'sync' in ('standard','two-clients')
    and sim->>'mode'=case when proof->>'policy'='dayling-all-v3' then 'full' else 'focused' end
    and sim->>'baseApp' ~ '^v[1-9][0-9]{0,5}[.](0|[1-9][0-9]{0,5})[.](0|[1-9][0-9]{0,5})$'
    and split_part(sim->>'baseApp','.',1)=split_part(r->>'app','.',1)
    and string_to_array(substr(sim->>'baseApp',2),'.')::int[]<string_to_array(substr(r->>'app',2),'.')::int[]
    and sim-array['policy','baseApp','mode','sync']='{}'::jsonb
    and not exists(select from jsonb_each(proof->'impact'->'devices') d
       where d.value ?| array['ownerWaived','manualExcluded','acceptedFailure'])) is not true
  then return false; end if;
  if sim->>'sync'='two-clients' then
   services:=(services-'two-device-online')||'["two-client-online"]'::jsonb;
  end if;
 end if;`)
  .replace(phones,"(sim is not null or "+phones+")")
}
export function migration(){
 const tools=policyId(),verification=verificationId()
 const modules=Object.fromEntries(Object.entries(jobs).map(([key,value])=>[key,value.suite]))
 return `-- Apply only to the existing invitation-only service after the first release.
begin;
do $$ begin
 if not exists(select from dayling_private.beta_settings where singleton
   and live is not null and live=trial and live->>'scope'='all' and not (report ? 'upcoming')
   and dayling_private.dayling_release_ready(live,report,true)) then
  raise exception 'A verified live release is required first' using errcode='23514';
 end if;
end $$;

create or replace function dayling_private.dayling_focused_ready(proof jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare
 map constant jsonb := ${json(profiles)};
 families constant jsonb := ${json(modules)};
 s jsonb:=proof->'selection';
 p jsonb:=s->'plan';
 wanted jsonb;
 omissions jsonb;
begin
 if (proof->>'policy'='${policy}' and proof->'automatic'='[]'::jsonb and proof->>'candidate'<>'v1.0.0'
  and proof->>'kind' in ('update','hotfix') and proof->'securityFix'='false'::jsonb
  and p->>'candidate'=proof->>'candidateId' and p->>'base' ~ '^[a-f0-9]{64}$' and p->>'base'<>p->>'candidate'
  and p->>'base'=proof->'impact'->>'from' and proof->>'deviceChecks'='impact'
  and p->>'verification'='${verification}' and p->>'tools'='${tools}'
  and p->>'diff' ~ '^[a-f0-9]{64}$' and jsonb_typeof(p->'areas')='array'
  and jsonb_typeof(s->'results')='array' and jsonb_typeof(p->'required')='array') is not true then return false; end if;
 if jsonb_array_length(p->'areas')=0
  or exists(select from jsonb_array_elements_text(p->'areas') a(name) where name is null or not (map ? name))
  or p->'areas' is distinct from (select jsonb_agg(k order by k collate "C")
      from (select distinct value k from jsonb_array_elements_text(p->'areas')) x) then return false; end if;
 select jsonb_agg(k order by k collate "C") into wanted from
  (select distinct j.k from jsonb_array_elements_text(p->'areas') a(name)
    cross join lateral jsonb_array_elements_text(map->a.name) j(k)) x;
 if wanted is null or wanted is distinct from p->'required' or
    p->>'id' is distinct from encode(sha256(convert_to(replace(jsonb_build_array(
      '${policy}',p->>'base',p->>'candidate',p->>'verification',p->>'tools',p->'areas',wanted,p->>'diff'
    )::text,', ',','),'UTF8')),'hex') then return false; end if;
 if jsonb_array_length(s->'results')<>jsonb_array_length(wanted) or exists(
  select from jsonb_array_elements(s->'results') with ordinality rowset(t,i)
   where (t->>'key'=wanted->>(i::int-1) and jsonb_typeof(t->'tests')='number' and t->'listed'=t->'tests'
   and t->>'tests' ~ '^[1-9][0-9]{0,8}$' and t->>'hash' ~ '^[0-9a-f]{64}$') is not true)
  or (select count(distinct result->>'hash') from jsonb_array_elements(s->'results') r(result))<>jsonb_array_length(wanted)
 then return false; end if;
 select jsonb_agg(jsonb_build_object('suite',name,'reason',
    case when exists(select from jsonb_array_elements_text(wanted) k(job) where families->>job=name)
     then '개별 검사만 실행' else '이번 변경에 영향 없음' end) order by n) into omissions
 from jsonb_array_elements_text(${json(suites)}) with ordinality t(name,n);
 return omissions is not distinct from s->'excluded';
end $$;
revoke all on function dayling_private.dayling_focused_ready(jsonb) from public,anon,authenticated;

${eligibility()}
create or replace function dayling_private.dayling_focus_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 incoming jsonb:=new.report->'upcoming';
 staged jsonb:=old.report->'upcoming';
begin
 if new.live is null and new.trial is null then return new; end if;
 -- The approved rollback snapshot keeps its original evidence. A fresh
 -- simulation must be bound to the live predecessor and to the staged plan.
 if incoming ? 'simulation' and incoming is distinct from staged then
  if old.live is null or incoming->'simulation'->>'baseApp' is distinct from old.live->>'app'
    or incoming->'impact'->>'from' is distinct from old.report->>'candidateId'
    or new.trial is not distinct from old.live or not dayling_private.dayling_release_ready(new.trial,incoming,false) then
   raise exception 'Invalid routine trial' using errcode='23514';
  end if;
 end if;
 if new.live is not null and new.live is distinct from old.live and
   (new.report ? 'simulation' or staged ? 'simulation') then
  if old.live=old.trial and not (old.report ? 'upcoming') and
    old.report->'rollback'->'release'=new.live and
    (new.report-'quotaBlocked')=((old.report->'rollback')-'quotaBlocked') then return new; end if;
  if old.live is null or new.live is distinct from old.trial or
    ((staged->'simulation')-'sync') is distinct from ((new.report->'simulation')-'sync')
    or new.report->'impact'->>'from' is distinct from old.report->>'candidateId'
    or new.report->'simulation'->>'baseApp' is distinct from old.live->>'app'
    or new.report->'automatic' is distinct from staged->'automatic'
    or new.report->'selection' is distinct from staged->'selection'
    or coalesce(old.report->>'quotaBlocked','false')<>'false'
    or (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)>old.max_friends
    or (select count(*) from dayling_private.beta_messages where requested>clock_timestamp()-interval '24 hours')>=old.daily_messages
    or not exists(select from dayling_private.beta_people where kind='operator' and personal_id is not null and revoked_at is null)
    or (select count(*) from dayling_private.beta_people p join dayling_private.dayling_documents d on d.owner=p.personal_id
       where p.kind='trial' and p.revoked_at is null and d.doc_key like 'attempts/%')
       <=coalesce((staged->>'beforeAttempts')::bigint,9223372036854775807)
  then raise exception 'A matching trial and live service checks are required' using errcode='23514'; end if;
 end if;
 -- A full update after a focused one inherits unrelated keys from v3's
 -- merge. Keep the prior selection solely in the rollback snapshot.
 if old.report->>'policy'='${policy}' and new.report->>'policy'='dayling-all-v3'
  and staged->>'policy'='dayling-all-v3' and new.live is distinct from old.live
  and new.report->'selection'=old.report->'selection' then
  new.report:=new.report-'selection';
 end if;
 if incoming->>'policy'='${policy}' and incoming is distinct from staged then
  if old.live is null or incoming->'selection'->'plan'->>'base' is distinct from old.report->>'candidateId'
    or split_part(new.trial->>'app','.',1) is distinct from split_part(old.live->>'app','.',1)
    or new.trial is not distinct from old.live or not dayling_private.dayling_release_ready(new.trial,incoming,false) then
   raise exception 'Invalid focused trial' using errcode='23514';
  end if;
 end if;
 if new.live is not null and new.live is distinct from old.live and
   (new.report->>'policy'='${policy}' or staged->>'policy'='${policy}') then
  if old.live=old.trial and not (old.report ? 'upcoming') and
    old.report->'rollback'->'release'=new.live and
    old.report->'rollback'->'selection' is not distinct from new.report->'selection' then return new; end if;
  if old.live is null or new.report->>'policy' is distinct from '${policy}'
    or staged->'selection' is distinct from new.report->'selection'
    or new.report->'selection'->'plan'->>'base' is distinct from old.report->>'candidateId' then
   raise exception 'The exact review must be staged against the active release' using errcode='23514';
  end if;
 end if;
 return new;
end $$;
revoke all on function dayling_private.dayling_focus_guard() from public,anon,authenticated;
create or replace trigger dayling_focus_review before update of live,trial,report on dayling_private.beta_settings
 for each row execute function dayling_private.dayling_focus_guard();
commit;
`
}
