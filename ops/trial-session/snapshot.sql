-- Read-only. No learner names, email addresses, individual answers or secrets.
with trial as (
select personal_id,granted_at,generation from dayling_private.beta_people where kind='trial' and personal_id is not null and revoked_at is null),
counts as (select count(*) filter(where t.personal_id is null) as other_docs, count(*) filter(where t.personal_id is null and d.doc_key like 'attempts/%') as other_attempts,
 count(*) filter(where t.personal_id is not null and d.doc_key like 'attempts/%') as attempts,
 count(*) filter(where t.personal_id is not null and d.doc_key like 'attempts/%' and to_timestamp((d.body->>'time')::double precision/1000) at time zone 'Asia/Seoul'>=date_trunc('day',now() at time zone 'Asia/Seoul')) as today,
 count(*) filter(where t.personal_id is not null and d.doc_key like 'sessions/%') as saved_sessions,
 count(*) filter(where t.personal_id is not null and d.doc_key like 'sessions/%' and coalesce((d.body->>'finished')::bigint,0)=0) as active_sessions
from dayling_private.dayling_documents d left join trial t on d.owner=t.personal_id),
settings as (select body from dayling_private.dayling_documents d inner join trial t on t.personal_id=d.owner where d.doc_key='prefs'),
auth_paths as (
 select count(*) as n,
   encode(sha256(convert_to(string_agg(pg_get_functiondef(p.oid), E'\n' order by n.nspname,p.proname,p.oid::regprocedure::text),'UTF8')),'hex') as body_hash
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='dayling_private' and p.proname in ('beta_access','beta_can_study','beta_code','beta_identity','beta_user_guard')
    or n.nspname='public' and p.proname in ('dayling_access','dayling_code')
),
seat as (
 select count(*) as active_trial, min(granted_at) as granted, min(generation) as generation from trial
),
mail as (
 select (select reserved from dayling_private.beta_mail_usage(now())) as messages,
  count(*) filter(where m.status in ('failed','limited') and m.requested>=now()-interval '24 hours') as failed,
  max(m.requested) filter(where m.status='failed') as last_failure,
  max(m.requested) filter(where m.status='used' and m.channel='check' and t.personal_id is not null and m.generation=t.generation) as last_request,
  max(m.used_at) filter(where m.status='used' and m.channel='check' and t.personal_id is not null and m.generation=t.generation) as last_authenticated,
  coalesce(to_jsonb((array_agg(m.used_at order by m.used_at desc) filter(
   where m.status='used' and m.channel='check' and t.personal_id is not null and m.generation=t.generation and m.used_at is not null))[1:6]),'[]'::jsonb) as recent_confirmations
 from dayling_private.beta_messages m
 join dayling_private.beta_people p on p.id=m.person
 left join trial t on t.personal_id=p.personal_id and p.kind='trial'
)
select now() as at_time,c.*,jsonb_build_object('rate',body->'audioRate','size',body->'config'->'size','exact',coalesce(body->'config'->'queryExact','false'::jsonb),'grade',body->'config'->'grade','level',body->'config'->'level','media',body->>'voice'='dayling:course-media','topic',coalesce(length(body->'config'->>'topic'),0)>0,'types',body->'config'->'types','manual',body->'config'->'manualTypes','search',coalesce(length(body->'config'->>'query'),0)>0,'repeats',body->'repeats','automatic',body->'config'->'autoGrade','autoAnswer',body->'playAnswer') as filters,live->>'app' as live,trial->>'app' as trial,report->'upcoming'->'beforeAttempts' as initial,
 live->>'id' as live_pack, trial->>'id' as trial_pack, report->>'candidateId' as active,
 report->'upcoming'->>'candidateId' as staged, report->'rollback'->>'candidateId' as fallback,
 report ? 'paused' as paused,coalesce((report->>'quotaBlocked')::boolean,false) as blocked,
 report->'upcoming'->'impact'->>'id' as staged_review,
 daily_messages,hourly_per_person,max_friends,
 (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null) as friends,
 (select count(*) from dayling_private.beta_people where kind='operator' and revoked_at is null and personal_id is not null) as operators,
 (select count(*) from dayling_private.beta_people where kind='trial' and revoked_at is null) as trial_seats,
 (select count(distinct personal_id) from dayling_private.beta_logins where issued>=now()-interval '31 days') as recent_people,
 pg_database_size(current_database()) as db_bytes,
 paths.n as path_count, paths.body_hash as auth_paths, seat.*,mail.*
from dayling_private.beta_settings cross join counts c cross join settings cross join auth_paths paths cross join seat cross join mail where singleton
