-- A reservation commits together with the seat. It never creates a login
-- challenge. Only the service records the result of the subsequent send.
create table dayling_private.beta_invite_mail (
 id uuid primary key,
 person uuid not null references dayling_private.beta_people(id) on delete cascade,
 generation integer not null check(generation>0),
 requested timestamptz not null default clock_timestamp(),
 status text not null default 'pending' check(status in ('pending','accepted','failed','unknown'))
);
create index beta_invite_mail_person on dayling_private.beta_invite_mail(person,requested desc);
create index beta_invite_mail_requested on dayling_private.beta_invite_mail(requested);
alter table dayling_private.beta_invite_mail enable row level security;
revoke all on dayling_private.beta_invite_mail from public,anon,authenticated,service_role;

-- Both send paths take the singleton lock before reading this rolling total.
-- Failures and uncertain handoffs still consume one slot. A failed invitation
-- is not a failed login message and must not change a login's retry budget.
create function dayling_private.beta_mail_usage(instant timestamptz)
returns table(reserved bigint,failed bigint,invited bigint,invite_limit integer)
language sql stable security invoker set search_path='' as $$
 select a.sent+b.sent, a.errors+b.errors, b.sent, 20
 from (select count(*) as sent, count(*) filter(where status in ('failed','limited')) as errors
       from dayling_private.beta_messages where requested>instant-interval '24 hours') a
 cross join (select count(*) as sent, count(*) filter(where status='failed') as errors
       from dayling_private.beta_invite_mail where requested>instant-interval '24 hours') b
$$;
revoke all on function dayling_private.beta_mail_usage(timestamptz) from public,anon,authenticated,service_role;

-- Per-recipient limits survive revoke and restore. They are separate from the
-- sign-in cooldown so an invited person can immediately request a login code.
create function dayling_private.beta_invite_retry(who uuid,hourly_limit integer)
returns timestamptz language sql stable security invoker set search_path='' as $$
 select greatest(max(requested)+interval '60 seconds',
                 (array_agg(requested order by requested desc))[hourly_limit]+interval '1 hour')
 from (select requested from dayling_private.beta_invite_mail where person=who
       order by requested desc limit hourly_limit) as recent
$$;
revoke all on function dayling_private.beta_invite_retry(uuid,integer) from public,anon,authenticated,service_role;

-- Same challenge lifecycle and per-person checks as the previous broker.
-- Only the daily count now includes invitation reservations.

create or replace function dayling_private.beta_code(
 op text, inbox text, channel_name text, challenge uuid, who uuid, sid uuid
) returns text language plpgsql security definer set search_path='' as $$
declare
 cfg dayling_private.beta_settings;
 recipient dayling_private.beta_people;
 msg dayling_private.beta_messages;
 instant timestamptz;
begin
 if op is null or inbox is null or challenge is null or channel_name is null or channel_name not in ('check','beta')
    or length(inbox)>254 then return 'denied'; end if;
 if op='begin' then
  select * into cfg from dayling_private.beta_settings for update;
 else
  select * into cfg from dayling_private.beta_settings;
 end if;
 select * into recipient from dayling_private.beta_people
   where email=lower(btrim(inbox)) and revoked_at is null for update;
 if not found or not dayling_private.beta_enabled(recipient.kind,channel_name,cfg.live is not null) then return 'denied'; end if;
 instant:=clock_timestamp();
 if op='begin' then
  if exists(select from dayling_private.beta_messages where person=recipient.id and requested>instant-interval '60 seconds')
   or (select count(*) from dayling_private.beta_messages where person=recipient.id and requested>instant-interval '1 hour')>=cfg.hourly_per_person
   or (select reserved from dayling_private.beta_mail_usage(instant))>=cfg.daily_messages
   then return 'limited'; end if;
  delete from dayling_private.beta_messages where requested<instant-interval '7 days';
  delete from dayling_private.beta_logins l where not exists(select from auth.sessions s where s.id=l.session_id);
  update dayling_private.beta_messages set status='replaced' where person=recipient.id and status in ('preparing','ready');
  insert into dayling_private.beta_messages(id,person,generation,channel,requested)
    values(challenge,recipient.id,recipient.generation,channel_name,instant);
  return 'reserved';
 end if;
 select * into msg from dayling_private.beta_messages where id=challenge and person=recipient.id
    and generation=recipient.generation and channel=channel_name for update;
 if not found or msg.requested<=instant-interval '10 minutes' then return 'expired'; end if;
 if op in ('ready','failed','limited') and msg.status='preparing' then
  update dayling_private.beta_messages set status=op where id=challenge;
  return op;
 end if;
 if msg.status<>'ready' then return 'denied'; end if;
 if op='try' then
  if msg.attempts>=5 then return 'limited'; end if;
  update dayling_private.beta_messages set attempts=attempts+1 where id=challenge;
  return 'verify';
 end if;
 if op<>'activate' or msg.attempts<1 or who is null or sid is null then return 'denied'; end if;
 if (recipient.personal_id is not null and recipient.personal_id<>who) or not exists(
  select from auth.users u join auth.sessions s on s.user_id=u.id
   where s.id=sid and u.id=who and lower(btrim(u.email))=recipient.email and u.email_confirmed_at is not null
    and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=instant)
    and s.created_at>=msg.requested and (s.not_after is null or s.not_after>instant)
 ) then return 'denied'; end if;
 update dayling_private.beta_messages set status='used',used_at=instant where id=challenge;
 update dayling_private.beta_people set personal_id=who,first_use=coalesce(first_use,instant) where id=recipient.id;
 insert into dayling_private.beta_logins(session_id,person,personal_id,generation,channel)
    values(sid,recipient.id,who,recipient.generation,channel_name);
 return 'active';
end $$;

-- No records, answers or notes are joined by this administrator API.
create or replace function dayling_private.beta_admin(op text,inbox text,expected_generation integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid;
 cfg dayling_private.beta_settings;
 target dayling_private.beta_people;
 normalized text := lower(btrim(inbox));
 max_offline_hours integer := 168;
 instant timestamptz;
 budget record;
begin
 select member_id into actor_id from dayling_private.beta_identity() where kind='operator' and channel='beta';
 if actor_id is null then raise exception 'Operation denied' using errcode='42501'; end if;
 if op is null or op not in ('enroll','revoke','restore','list') then raise exception 'Invalid operation'; end if;
 select * into cfg from dayling_private.beta_settings for update;
 instant:=clock_timestamp();
 select * into budget from dayling_private.beta_mail_usage(instant);
 if op<>'list' then
  if normalized is null or length(normalized)>254 or normalized !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    return jsonb_build_object('error','invalid'); end if;
  select * into target from dayling_private.beta_people where email=normalized for update;
  if op='enroll' and found then return jsonb_build_object('error','duplicate'); end if;
  if op<>'enroll' and (target.id is null or target.kind<>'friend' or target.generation is distinct from expected_generation
     or (op='revoke') is distinct from (target.revoked_at is null)) then
    return jsonb_build_object('error','stale'); end if;
  if op in ('enroll','restore') and
    (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)>=cfg.max_friends
    then return jsonb_build_object('error','capacity'); end if;
  if op in ('enroll','restore') and (
    coalesce(cfg.report->>'quotaBlocked','false')='true' or
    budget.reserved>=cfg.daily_messages
  ) then return jsonb_build_object('error','limited'); end if;
  case op
   when 'enroll' then
    insert into dayling_private.beta_people(email) values(normalized) returning * into target;
   when 'revoke' then
    update dayling_private.beta_people set revoked_at=clock_timestamp(),generation=generation+1 where id=target.id;
   when 'restore' then
    update dayling_private.beta_people set revoked_at=null,granted_at=clock_timestamp(),first_use=null,
      generation=generation+1 where id=target.id;
  end case;
  delete from dayling_private.beta_logins where person=target.id;
  update dayling_private.beta_messages set status='replaced' where person=target.id and status in ('preparing','ready');
  insert into dayling_private.beta_events(actor,subject,action) values(actor_id,target.id,op);
 end if;
 return jsonb_build_object(
  'release',cfg.live,'report',cfg.report,'checked',cfg.last_check,'maxFriends',cfg.max_friends,'offlineHours',max_offline_hours,
  'mailLimit',cfg.daily_messages,
  'reserved',budget.reserved,'failed',budget.failed,
  'inviteReserved',budget.invited,'inviteLimit',budget.invite_limit,
  'members',coalesce((select jsonb_agg(jsonb_build_object(
    'address',i.email,'version',i.generation,'registered',i.created_at,'invited',i.granted_at,'revoked',i.revoked_at,
    'status',case when i.revoked_at is not null then 'revoked' when cfg.live is null then 'closed' when i.first_use is null then 'waiting' else 'active' end
   ) || jsonb_strip_nulls(jsonb_build_object(
    'mail',case when last_mail.status='pending' and last_mail.requested<=instant-interval '60 seconds'
               then 'unknown' else last_mail.status end,
    'mailAt',last_mail.requested,
    'retryAt',dayling_private.beta_invite_retry(i.id,cfg.hourly_per_person)
   )) order by i.granted_at desc,i.email)
   from dayling_private.beta_people i
   left join lateral (
    select requested,status from dayling_private.beta_invite_mail m where m.person=i.id and m.generation=i.generation
    order by requested desc limit 1
   ) last_mail on true where i.kind='friend'),'[]'::jsonb),
  'events',coalesce((select jsonb_agg(jsonb_build_object('action',e.action,'date',e.at_time,'detail',e.detail,
     'address',e.email,'actor',case when e.actor is null then 'system' when e.action='erase' then 'self' else 'operator' end)
     order by e.seq desc)
   from (select l.seq,l.action,l.at_time,l.detail,l.actor,m.email from dayling_private.beta_events l
    left join dayling_private.beta_people m on m.id=l.subject and m.kind='friend'
     order by l.seq desc limit 60) e),'[]'::jsonb)
 );
end $$;

-- An authenticated session alone is insufficient. Recheck the live operator
-- before locking and again after waiting for another transaction.
create function dayling_private.beta_reserve_invite(
 op text, inbox text, expected_generation integer, request_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cfg dayling_private.beta_settings;
 target dayling_private.beta_people;
 normalized text := lower(btrim(inbox));
 local_part text := split_part(normalized,'@',1);
 domain_part text := split_part(normalized,'@',2);
 usage_now record;
 instant timestamptz;
 answer jsonb;
begin
 if not exists(select from dayling_private.beta_identity() where kind='operator' and channel='beta')
   then raise exception 'Operation denied' using errcode='42501'; end if;
 if op is null or op not in ('enroll','restore','resend') or request_id is null
    or (op='enroll') is distinct from (expected_generation is null) or expected_generation<1
    or normalized is null or length(normalized)>254 or normalized<>local_part||'@'||domain_part
    or length(local_part) not between 1 and 64
    or local_part !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+$'
    or local_part like '.%' or local_part like '%.' or local_part like '%..%'
    or position('.' in domain_part)=0
    or exists(select from unnest(string_to_array(domain_part,'.')) as parts(label)
              where label !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$')
   then return jsonb_build_object('error','invalid'); end if;
 select * into cfg from dayling_private.beta_settings where singleton for update;
 if not exists(select from dayling_private.beta_identity() where kind='operator' and channel='beta')
   then raise exception 'Operation denied' using errcode='42501'; end if;
 if cfg.live is null or cfg.report ? 'paused' then return jsonb_build_object('error','unavailable'); end if;
 if exists(select from dayling_private.beta_invite_mail m where m.id=request_id)
   then return jsonb_build_object('error','already'); end if;
 select * into target from dayling_private.beta_people where email=normalized for update;
 if op='enroll' and found then return jsonb_build_object('error','duplicate'); end if;
 if op<>'enroll' and (target.id is null or target.kind<>'friend'
    or target.generation is distinct from expected_generation
    or (op='restore') is distinct from (target.revoked_at is not null))
   then return jsonb_build_object('error','stale'); end if;
 instant:=clock_timestamp();
 if target.id is not null and dayling_private.beta_invite_retry(target.id,cfg.hourly_per_person)>instant
   then return jsonb_build_object('error','cooldown'); end if;
 select * into usage_now from dayling_private.beta_mail_usage(instant);
 -- Always leave at least one of the combined daily slots for sign-in.
 if coalesce(cfg.report->>'quotaBlocked','false')='true'
    or usage_now.reserved+1>=cfg.daily_messages or usage_now.invited>=usage_now.invite_limit
   then return jsonb_build_object('error','limited'); end if;
 if op in ('enroll','restore') then
  answer:=dayling_private.beta_admin(op,normalized,expected_generation);
  if answer ? 'error' then return answer; end if;
  select * into strict target from dayling_private.beta_people where email=normalized and kind='friend' and revoked_at is null;
 end if;
 insert into dayling_private.beta_invite_mail(id,person,generation)
   values(request_id,target.id,target.generation);
 return jsonb_build_object('send',true,'address',target.email,'request_id',request_id);
end $$;
revoke all on function dayling_private.beta_reserve_invite(text,text,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function dayling_private.beta_reserve_invite(text,text,integer,uuid) to authenticated;
create function public.dayling_reserve_invite(op text,inbox text,expected_generation integer,request_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select dayling_private.beta_reserve_invite(op,inbox,expected_generation,request_id)
$$;
revoke all on function public.dayling_reserve_invite(text,text,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.dayling_reserve_invite(text,text,integer,uuid) to authenticated;

-- Finalizing twice cannot overwrite the first result or affect membership.
-- A late response for an older generation is never shown for a new grant.
create function dayling_private.beta_finish_invite(request_id uuid,result text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if result is null or result not in ('accepted','failed','unknown') then return false; end if;
 update dayling_private.beta_invite_mail set status=result where id=request_id and status='pending';
 return found;
end $$;
revoke all on function dayling_private.beta_finish_invite(uuid,text) from public,anon,authenticated,service_role;
grant execute on function dayling_private.beta_finish_invite(uuid,text) to service_role;
create function public.dayling_finish_invite(request_id uuid,result text)
returns boolean language sql security invoker set search_path='' as $$
 select dayling_private.beta_finish_invite(request_id,result)
$$;
revoke all on function public.dayling_finish_invite(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.dayling_finish_invite(uuid,text) to service_role;
