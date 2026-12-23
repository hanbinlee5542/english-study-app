-- Apply once per Supabase project. Never put an admin key in the web app.
create schema if not exists dayling_private;
revoke all on schema dayling_private from public,anon,authenticated;
grant usage on schema dayling_private to authenticated;

create table if not exists dayling_private.dayling_revisions (
 owner uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 0 check (revision >= 0)
);
create table if not exists dayling_private.dayling_documents (
 owner uuid not null references auth.users(id) on delete cascade,
 doc_key text not null check (length(doc_key) between 1 and 220 and
  (doc_key='prefs' or doc_key ~ '^(meta|attempts|seconds|sessions)/.+$')),
 revision bigint not null,
 body jsonb not null check (jsonb_typeof(body) = case when doc_key like 'seconds/%' then 'number' else 'object' end),
 primary key(owner,doc_key)
);
create index if not exists dayling_owner_rev on dayling_private.dayling_documents(owner,revision);
alter table dayling_private.dayling_revisions enable row level security;
alter table dayling_private.dayling_documents enable row level security;
revoke all on dayling_private.dayling_revisions,dayling_private.dayling_documents from public,anon,authenticated;
grant select,insert,update on dayling_private.dayling_revisions,dayling_private.dayling_documents to authenticated;
create policy own_revision on dayling_private.dayling_revisions for all to authenticated
 using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy own_document on dayling_private.dayling_documents for all to authenticated
 using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);

create or replace function public.dayling_exchange(expected bigint,patch jsonb,expected_owner uuid)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
 person uuid := auth.uid();
 current_rev bigint;
 result jsonb;
begin
 if person is null or expected_owner is distinct from person or expected is null or expected < 0 or patch is null or jsonb_typeof(patch) <> 'object' then
   raise exception 'Invalid exchange';
 end if;
 insert into dayling_private.dayling_revisions(owner,revision) values(person,0) on conflict do nothing;
 select revision into current_rev from dayling_private.dayling_revisions where owner=person for update;
 if current_rev <> expected then
   select coalesce(jsonb_object_agg(doc_key,body),'{}'::jsonb) into result
   from dayling_private.dayling_documents where owner=person and revision>expected;
   return jsonb_build_object('accepted',false,'revision',current_rev,'documents',result);
 end if;
 if patch <> '{}'::jsonb then
   current_rev:=current_rev+1;
   insert into dayling_private.dayling_documents(owner,doc_key,revision,body)
     select person,key,current_rev,value from jsonb_each(patch)
     on conflict(owner,doc_key) do update set revision=excluded.revision,body=excluded.body;
   update dayling_private.dayling_revisions set revision=current_rev where owner=person;
 end if;
 return jsonb_build_object('accepted',true,'revision',current_rev,'documents','{}'::jsonb);
end;
$$;
revoke execute on function public.dayling_exchange(bigint,jsonb,uuid) from public,anon;
grant execute on function public.dayling_exchange(bigint,jsonb,uuid) to authenticated;

-- Only the authenticated owner can delete their own account.
create or replace function dayling_private.delete_own_account(expected_owner uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
 if auth.uid() is null or expected_owner is distinct from auth.uid() then raise exception 'Authentication required'; end if;
 delete from auth.users where id=auth.uid();
end;
$$;
revoke execute on function dayling_private.delete_own_account(uuid) from public,anon;
grant execute on function dayling_private.delete_own_account(uuid) to authenticated;

-- Keep the definer outside the schemas exposed to the Data API.
create or replace function public.dayling_delete_account(expected_owner uuid)
returns void language sql security invoker set search_path = ''
as $$ select dayling_private.delete_own_account(expected_owner) $$;
revoke execute on function public.dayling_delete_account(uuid) from public,anon;
grant execute on function public.dayling_delete_account(uuid) to authenticated;
