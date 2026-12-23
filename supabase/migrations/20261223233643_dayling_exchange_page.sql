-- This additive endpoint keeps the original exchange available to older clients.
-- An authenticated client can only request its own changes, even on later pages.
create function public.dayling_exchange_page(expected bigint,patch jsonb,expected_owner uuid,after_key text)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
 person uuid := auth.uid();
 current_rev bigint;
 documents jsonb;
 last_key text;
 more boolean;
begin
 if person is null or expected_owner is distinct from person or expected is null or expected<0
   or patch is null or jsonb_typeof(patch)<>'object'
   or (after_key is not null and (length(after_key) not between 1 and 220 or patch<>'{}'::jsonb)) then
   raise exception 'Invalid exchange';
 end if;
 if after_key is null then
   insert into dayling_private.dayling_revisions(owner,revision) values(person,0) on conflict do nothing;
 end if;
 -- Serialize against the original writer for this page only. The client
 -- restarts a read if the account revision moves between two requests.
 select revision into current_rev from dayling_private.dayling_revisions where owner=person for update;
 if current_rev is null or current_rev<expected or (current_rev=expected and after_key is not null) then
   raise exception 'Invalid revision';
 end if;
 if current_rev=expected then
   if patch='{}'::jsonb then
     return jsonb_build_object('accepted',true,'revision',current_rev,'documents','{}'::jsonb);
   end if;
   return public.dayling_exchange(expected,patch,expected_owner);
 end if;
 -- Keyset pagination avoids offset drift. Include one large record intact
 -- so a single long lesson cannot prevent progress through the account.
 with candidates as (
   select doc_key,body from dayling_private.dayling_documents
   where owner=person and revision>expected and (after_key is null or doc_key>after_key)
   order by doc_key limit 257
 ), sized as (
   select doc_key,body,row_number() over w as pos,
     sum(octet_length(to_json(doc_key)::text)+octet_length(body::text)+4) over w as bytes
   from candidates window w as (order by doc_key rows unbounded preceding)
 ), page as (
   select doc_key,body,pos=1 or (pos<=256 and bytes<=524288) as keep from sized
 )
 select coalesce(jsonb_object_agg(doc_key,body) filter (where keep),'{}'::jsonb),
   max(doc_key) filter (where keep),bool_or(not keep)
 into documents,last_key,more from page;
 return jsonb_build_object('accepted',false,'revision',current_rev,'documents',documents,
   'next_key',case when more then last_key else null end);
end;
$$;

revoke execute on function public.dayling_exchange_page(bigint,jsonb,uuid,text) from public,anon;
grant execute on function public.dayling_exchange_page(bigint,jsonb,uuid,text) to authenticated;
