-- Change the release checklist only. The staged trial, online sync, leases,
-- records and invitation rights stay intact. Old reports must be refreshed
-- with the new policy before the existing trigger will permit publication.
create or replace function dayling_private.dayling_release_ready(r jsonb, proof jsonb, publishing boolean)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare
 grades text[]:=array['Pre-A1','A1','A2','B1','B2','C1','C2'];
 services constant jsonb := '["check-https","beta-https","external-mail","invited-study","operator","free-tier","two-device-online"]'::jsonb;
 item jsonb;
begin
 if (publishing is not null and r->>'scope'='all' and r->>'app' ~ '^v[1-9][0-9]{0,5}[.](0|[1-9][0-9]{0,5})[.](0|[1-9][0-9]{0,5})$'
   and r->>'commit' ~ '^[a-f0-9]{40}$' and r->>'id' ~ '^[a-f0-9]{64}$'
   and proof->>'policy'='dayling-all-v2' and proof->'release'=r
   and proof->>'candidateId' ~ '^[a-f0-9]{64}$' and proof->>'candidate'=r->>'app'
   and proof->>'packageId'=r->>'id' and proof->>'deviceChecks'='full' and proof->'deferred'='[]'::jsonb
   and proof->'automatic'='["validation","unit","build","gateway","beta","pc","mobile","cloud"]'::jsonb
   and jsonb_typeof(proof->'services')='array' and (proof->'services') <@ services
   and proof->'services' @> '["check-https","beta-https"]'::jsonb
   and jsonb_typeof(proof->'grades')='array' and jsonb_array_length(proof->'grades')=7) is not true
 then return false; end if;
 for idx in 1..7 loop
  item:=proof->'grades'->(idx-1);
  if (item->>'name'=grades[idx] and jsonb_typeof(item->'total')='number'
    and item->>'total' ~ '^[1-9][0-9]*$' and item->'total'=item->'complete'
    and item @> '{"changed":0,"pending":0,"aliasOpen":0,"excluded":0}'::jsonb) is not true
  then return false; end if;
 end loop;
 if not publishing then return true; end if;
 return coalesce(proof->'blocks'='[]'::jsonb
   and proof->'devices'='["iphone-browser","iphone-installed","android-browser","android-installed"]'::jsonb
   and proof->'services'=services,false);
end $$;
revoke all on function dayling_private.dayling_release_ready(jsonb,jsonb,boolean) from public,anon,authenticated;
