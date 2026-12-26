-- Invite-only beta on a dedicated Supabase project. There are no email
-- addresses, credentials, or enabled releases in this migration.
create table dayling_private.beta_settings (
 singleton boolean primary key default true check(singleton),
 max_friends integer not null default 10 check(max_friends between 1 and 1000),
 daily_messages integer not null default 120 check(daily_messages between 1 and 300),
 hourly_per_person integer not null default 6 check(hourly_per_person between 1 and 30),
 trial jsonb, live jsonb,
 report jsonb not null default '{}'::jsonb,
 last_check timestamptz not null default now(),
 check(trial is null or coalesce((jsonb_typeof(trial)='object' and trial ?& array['id','scope','commit','content','app'] and
   (trial->>'id') ~ '^[a-f0-9]{64}$' and (trial->>'scope') in ('intro','all')),false)),
 check(live is null or coalesce((jsonb_typeof(live)='object' and live ?& array['id','scope','commit','content','app'] and
   (live->>'id') ~ '^[a-f0-9]{64}$' and (live->>'scope') in ('intro','all')),false))
);
insert into dayling_private.beta_settings(singleton) values(true);

create table dayling_private.beta_people (
 id uuid primary key default gen_random_uuid(),
 email text not null unique check(email=lower(btrim(email)) and length(email)<=254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
 kind text not null default 'friend' check(kind in ('operator','trial','friend')),
 generation integer not null default 1 check(generation>0),
 personal_id uuid unique,
 created_at timestamptz not null default now(),
 granted_at timestamptz not null default now(),
 first_use timestamptz,
 revoked_at timestamptz
);
create unique index beta_single_operator on dayling_private.beta_people(kind) where kind='operator';
create table dayling_private.beta_logins (
 session_id uuid primary key,
 person uuid not null references dayling_private.beta_people(id),
 personal_id uuid not null,
 generation integer not null,
 channel text not null check(channel in ('beta','check')),
 issued timestamptz not null default now()
);
create index beta_login_person on dayling_private.beta_logins(person);
-- Challenges store only opaque ids, counters and timestamps. Auth creates
-- and validates the code. Deleting or reissuing a seat invalidates it.
create table dayling_private.beta_messages (
 id uuid primary key,
 person uuid not null references dayling_private.beta_people(id),
 generation integer not null,
 channel text not null check(channel in ('beta','check')),
 requested timestamptz not null default now(),
 status text not null default 'preparing' check(status in ('preparing','ready','failed','replaced','used','limited')),
 attempts integer not null default 0 check(attempts between 0 and 5),
 used_at timestamptz
);
create index beta_person_requests on dayling_private.beta_messages(person,requested desc);
create index beta_requests on dayling_private.beta_messages(requested);
create table dayling_private.beta_events (
 seq bigint generated always as identity primary key, actor uuid, subject uuid,
 action text not null check(action in ('enroll','revoke','restore','erase','trial','publish','rollback','pause','capacity')),
 detail text check(length(detail)<=500), at_time timestamptz not null default now()
);
alter table dayling_private.beta_settings enable row level security;
alter table dayling_private.beta_people enable row level security;
alter table dayling_private.beta_logins enable row level security;
alter table dayling_private.beta_messages enable row level security;
alter table dayling_private.beta_events enable row level security;
revoke all on dayling_private.beta_settings,dayling_private.beta_people,dayling_private.beta_logins,
 dayling_private.beta_messages,dayling_private.beta_events from public,anon,authenticated;
grant usage on schema dayling_private to service_role;

-- The test inbox is never a friend. The operator can enroll friends before
-- launch, but cannot study on the production URL until the release is live.
create function dayling_private.beta_enabled(kind text,channel text,opened boolean)
returns boolean language sql immutable set search_path='' as $$
 select case when channel='check' then kind='trial'
             when channel='beta' then kind='operator' or (opened and kind='friend')
             else false end
$$;
revoke all on function dayling_private.beta_enabled(text,text,boolean) from public,anon,authenticated;

-- A provider-side signup can never create an account outside an active,
-- server-approved code request. This check does not rely on a UI or a JWT
-- supplied by the person attempting to register.
create function dayling_private.beta_user_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 entry dayling_private.beta_people;
begin
 if tg_op='DELETE' then
  update dayling_private.beta_people set personal_id=null,first_use=null,generation=generation+1,
    revoked_at=case when kind='friend' then clock_timestamp() else revoked_at end
    where personal_id=old.id returning * into entry;
  if found then
   delete from dayling_private.beta_logins where person=entry.id;
   update dayling_private.beta_messages set status='replaced' where person=entry.id and status in ('preparing','ready');
   insert into dayling_private.beta_events(actor,subject,action) values(old.id,entry.id,'erase');
  end if;
  return old;
 end if;
 if tg_op='UPDATE' and lower(btrim(old.email)) is not distinct from lower(btrim(new.email)) then return new; end if;
 if tg_op='UPDATE' or new.is_anonymous is true or new.email is null or not exists(
  select 1 from dayling_private.beta_people i
  join dayling_private.beta_messages m on m.person=i.id and m.generation=i.generation
  cross join dayling_private.beta_settings s
  where i.email=lower(btrim(new.email)) and i.revoked_at is null and i.personal_id is null
   and m.status='preparing' and m.requested>clock_timestamp()-interval '2 minutes'
   and dayling_private.beta_enabled(i.kind,m.channel,s.live is not null)
 ) then raise exception 'Registration unavailable' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function dayling_private.beta_user_guard() from public,anon,authenticated;
create trigger dayling_registration before insert or update of email on auth.users
 for each row execute function dayling_private.beta_user_guard();
create trigger dayling_erasure after delete on auth.users
 for each row execute function dayling_private.beta_user_guard();

-- A JWT alone is insufficient. Resolve its live Auth session, the verified
-- email, the user id and the exact invitation generation on every request.
create function dayling_private.beta_identity()
returns table(person uuid,member_id uuid,login uuid,kind text,channel text,release jsonb)
language sql stable security definer set search_path='' as $$
 select i.id, u.id, s.id, i.kind, l.channel,
    case when l.channel='check' then cfg.trial else cfg.live end
 from dayling_private.beta_people i
 join auth.users u on u.id=i.personal_id and lower(btrim(u.email))=i.email
 join auth.sessions s on s.user_id=u.id
 join dayling_private.beta_logins l on l.session_id=s.id and l.personal_id=u.id
    and l.person=i.id and l.generation=i.generation
 cross join dayling_private.beta_settings cfg
 where u.id=(select auth.uid()) and s.id::text=(select auth.jwt()->>'session_id')
   and s.created_at>=i.granted_at and (s.not_after is null or s.not_after>now())
   and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
   and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
   and i.revoked_at is null and dayling_private.beta_enabled(i.kind,l.channel,cfg.live is not null)
$$;
revoke all on function dayling_private.beta_identity() from public,anon,authenticated;
create function dayling_private.beta_can_study() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from dayling_private.beta_identity() b where b.release is not null)
$$;
revoke all on function dayling_private.beta_can_study() from public,anon;
grant execute on function dayling_private.beta_can_study() to authenticated;

create function dayling_private.beta_access(target text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object(
    'allowed',true,'admin',b.kind='operator','user',b.member_id,'session',b.login,'channel',b.channel,
    'now',floor(extract(epoch from statement_timestamp())*1000)::bigint,'release',b.release
  ) from dayling_private.beta_identity() b where b.channel=target),jsonb_build_object('allowed',false))
$$;
revoke all on function dayling_private.beta_access(text) from public,anon;
grant execute on function dayling_private.beta_access(text) to authenticated;
create function public.dayling_access(target text) returns jsonb language sql stable security invoker set search_path='' as $$
 select dayling_private.beta_access(target)
$$;
revoke all on function public.dayling_access(text) from public,anon;
grant execute on function public.dayling_access(text) to authenticated;

-- Only the server-side mail broker may open or close challenges. Serialize
-- sends across all inboxes before reserving the remaining free quota.
create function dayling_private.beta_code(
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
   or (select count(*) from dayling_private.beta_messages where requested>instant-interval '24 hours')>=cfg.daily_messages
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
revoke all on function dayling_private.beta_code(text,text,text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function dayling_private.beta_code(text,text,text,uuid,uuid,uuid) to service_role;
create function public.dayling_code(op text,inbox text,channel_name text,challenge uuid,who uuid default null,sid uuid default null)
returns text language sql security invoker set search_path='' as $$
 select dayling_private.beta_code(op,inbox,channel_name,challenge,who,sid)
$$;
revoke all on function public.dayling_code(text,text,text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.dayling_code(text,text,text,uuid,uuid,uuid) to service_role;

-- No records, answers or notes are joined by this administrator API.
create function dayling_private.beta_admin(op text,inbox text,expected_generation integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid;
 cfg dayling_private.beta_settings;
 target dayling_private.beta_people;
 normalized text := lower(btrim(inbox));
 max_offline_hours integer := 168;
begin
 select member_id into actor_id from dayling_private.beta_identity() where kind='operator' and channel='beta';
 if actor_id is null then raise exception 'Operation denied' using errcode='42501'; end if;
 if op is null or op not in ('enroll','revoke','restore','list') then raise exception 'Invalid operation'; end if;
 select * into cfg from dayling_private.beta_settings for update;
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
    (select count(*) from dayling_private.beta_messages where requested>clock_timestamp()-interval '24 hours')>=cfg.daily_messages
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
  'reserved',(select count(*) from dayling_private.beta_messages where requested>now()-interval '24 hours'),
  'failed',(select count(*) from dayling_private.beta_messages where requested>now()-interval '24 hours' and status in ('failed','limited')),
  'members',coalesce((select jsonb_agg(jsonb_build_object(
    'address',i.email,'version',i.generation,'registered',i.created_at,'invited',i.granted_at,'revoked',i.revoked_at,
    'status',case when i.revoked_at is not null then 'revoked' when cfg.live is null then 'closed' when i.first_use is null then 'waiting' else 'active' end
   ) order by i.granted_at desc,i.email) from dayling_private.beta_people i where i.kind='friend'),'[]'::jsonb),
  'events',coalesce((select jsonb_agg(jsonb_build_object('action',e.action,'date',e.at_time,'detail',e.detail,
     'address',e.email,'actor',case when e.actor is null then 'system' when e.action='erase' then 'self' else 'operator' end)
     order by e.seq desc)
   from (select l.seq,l.action,l.at_time,l.detail,l.actor,m.email from dayling_private.beta_events l
    left join dayling_private.beta_people m on m.id=l.subject and m.kind='friend'
     order by l.seq desc limit 60) e),'[]'::jsonb)
 );
end $$;
revoke all on function dayling_private.beta_admin(text,text,integer) from public,anon;
grant execute on function dayling_private.beta_admin(text,text,integer) to authenticated;
create function public.dayling_invites(op text default 'list',inbox text default '',expected_generation integer default null)
returns jsonb language sql security invoker set search_path='' as $$
 select dayling_private.beta_admin(op,inbox,expected_generation)
$$;
revoke all on function public.dayling_invites(text,text,integer) from public,anon;
grant execute on function public.dayling_invites(text,text,integer) to authenticated;

-- Keep owner checks from both existing sync implementations. Restrictive
-- policies ALSO protect the tables when the functions are called directly.
create policy beta_documents on dayling_private.dayling_documents as restrictive
 for all to authenticated using ((select dayling_private.beta_can_study()))
 with check ((select dayling_private.beta_can_study()));
create policy beta_revisions on dayling_private.dayling_revisions as restrictive
 for all to authenticated using ((select dayling_private.beta_can_study()))
 with check ((select dayling_private.beta_can_study()));

alter function public.dayling_exchange(bigint,jsonb,uuid) set schema dayling_private;
alter function public.dayling_exchange_page(bigint,jsonb,uuid,text) set schema dayling_private;
create function public.dayling_exchange(expected bigint,patch jsonb,expected_owner uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if not dayling_private.beta_can_study() then raise exception 'Beta access required' using errcode='42501'; end if;
 return dayling_private.dayling_exchange(expected,patch,expected_owner);
end $$;
create function public.dayling_exchange_page(expected bigint,patch jsonb,expected_owner uuid,after_key text)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if not dayling_private.beta_can_study() then raise exception 'Beta access required' using errcode='42501'; end if;
 return dayling_private.dayling_exchange_page(expected,patch,expected_owner,after_key);
end $$;
revoke all on function public.dayling_exchange(bigint,jsonb,uuid),public.dayling_exchange_page(bigint,jsonb,uuid,text) from public,anon;
grant execute on function public.dayling_exchange(bigint,jsonb,uuid),public.dayling_exchange_page(bigint,jsonb,uuid,text) to authenticated;
create or replace function dayling_private.delete_own_account(expected_owner uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if expected_owner is null or not exists(select from dayling_private.beta_identity() where member_id=expected_owner)
   then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from auth.users where id=auth.uid();
end $$;
revoke all on function dayling_private.delete_own_account(uuid) from public,anon;
grant execute on function dayling_private.delete_own_account(uuid) to authenticated;
