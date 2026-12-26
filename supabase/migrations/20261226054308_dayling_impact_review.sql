-- Only deployment evidence changes. Keep the active trial, invitations,
-- existing sign-ins, personal data and the seven-day lease unchanged.
-- All eight automated suites still belong to the candidate being shipped.
create function dayling_private.dayling_impact_ready(proof jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare
 plan jsonb:=proof->'impact';
 phones constant jsonb:='["iphone-browser","iphone-installed","android-browser","android-installed"]';
 core constant jsonb:='["signIn","study","listening","retryMic","deniedMic","typedFallback","resume","offline","hints"]';
 effects constant jsonb:='{
  "hints":["hints"],
  "study":["study","hints","typedFallback","resume"],
  "speech":["retryMic","deniedMic","typedFallback","study","resume"],
  "audio":["listening","silentMedia","hints","retryMic"],
  "offline":["offline","resume","signIn","two-device-online"],
  "sync":["study","resume","offline","two-device-online"],
  "auth":["signIn","resume","offline","external-mail","two-device-online"]
 }';
 required jsonb;
 excluded jsonb:='[]';
 combined jsonb;
 item jsonb;
 name text;
 area text;
begin
 if (jsonb_typeof(proof->'devices')='array' and proof->'devices' <@ phones
  and jsonb_typeof(proof->'blocks')='array') is not true then return false; end if;
 if proof->>'deviceChecks'='full' then return not (proof ? 'impact'); end if;
 if (proof->>'deviceChecks'='impact' and jsonb_typeof(plan)='object'
  and plan->>'from' ~ '^[a-f0-9]{64}$' and plan->>'from'<>proof->>'candidateId'
  and jsonb_typeof(plan->'areas')='array' and jsonb_typeof(plan->'services')='array'
  and plan->'services' <@ '["external-mail","two-device-online"]'::jsonb
  and proof->'services' @> (plan->'services')
  and jsonb_typeof(plan->'devices')='object'
  and (plan->'devices')-array['iphone-browser','iphone-installed','android-browser','android-installed']='{}'::jsonb
  and plan->>'id'=encode(sha256(convert_to(replace(
    jsonb_build_array(plan->>'from',proof->>'candidateId',plan->'areas')::text,', ',','),'UTF8')),'hex')
 ) is not true then return false; end if;
 for area in select jsonb_array_elements_text(plan->'areas') loop
  if area='all' then
   excluded:=core||'["silentMedia","external-mail","two-device-online"]'::jsonb;
   continue;
  end if;
  if area is null or not (effects ? area) then return false; end if;
  excluded:=excluded||(effects->area);
 end loop;
 if exists(select from jsonb_array_elements_text(plan->'services') t(k) where excluded ? k) then return false; end if;
 for name in select jsonb_array_elements_text(phones) loop
  item:=plan->'devices'->name;
  required:=core;
  if name like 'iphone-%' then required:=required||'["silentMedia"]'::jsonb; end if;
  if (jsonb_typeof(item->'current')='array' and jsonb_typeof(item->'reused')='array'
   and jsonb_typeof(item->'missing')='array') is not true then return false; end if;
  combined:=(item->'current')||(item->'reused')||(item->'missing');
  -- Each case must occur exactly once. A retained case cannot cover
  -- functionality touched by this edit, even in an otherwise complete set.
  if jsonb_array_length(combined)<>jsonb_array_length(required)
   or not (combined @> required and combined <@ required)
   or exists(select from jsonb_array_elements_text(item->'reused') t(k) where excluded ? k)
   or ((proof->'devices') ? name) is distinct from (item->'missing'='[]'::jsonb)
  then return false; end if;
 end loop;
 return true;
end $$;
revoke all on function dayling_private.dayling_impact_ready(jsonb) from public,anon,authenticated;

create or replace function dayling_private.dayling_release_ready(r jsonb, proof jsonb, publishing boolean)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare
 grades text[]:=array['Pre-A1','A1','A2','B1','B2','C1','C2'];
 services constant jsonb := '["check-https","beta-https","external-mail","invited-study","operator","free-tier","two-device-online"]'::jsonb;
 item jsonb;
begin
 if (publishing is not null and r->>'scope'='all' and r->>'app' ~ '^v[1-9][0-9]{0,5}[.](0|[1-9][0-9]{0,5})[.](0|[1-9][0-9]{0,5})$'
   and r->>'commit' ~ '^[a-f0-9]{40}$' and r->>'id' ~ '^[a-f0-9]{64}$'
   and proof->>'policy'='dayling-all-v3' and proof->'release'=r
   and proof->>'candidateId' ~ '^[a-f0-9]{64}$' and proof->>'candidate'=r->>'app'
   and proof->>'packageId'=r->>'id' and proof->'deferred'='[]'::jsonb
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
 if not dayling_private.dayling_impact_ready(proof) then return false; end if;
 if not publishing then return true; end if;
 return coalesce(proof->'blocks'='[]'::jsonb
   and proof->'devices'='["iphone-browser","iphone-installed","android-browser","android-installed"]'::jsonb
   and proof->'services'=services,false);
end $$;
revoke all on function dayling_private.dayling_release_ready(jsonb,jsonb,boolean) from public,anon,authenticated;

-- Even a complete replacement proof must reference the staged comparison.
-- Cancelling, closing and reverting to the saved release retain their rules.
create function dayling_private.dayling_impact_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 staged jsonb:=coalesce(old.report->'upcoming',old.report);
begin
 if new.live is not null and new.live is distinct from old.live and new.live=old.trial
   and (staged->>'deviceChecks' is distinct from new.report->>'deviceChecks'
    or staged->'impact'->>'id' is distinct from new.report->'impact'->>'id') then
  raise exception 'Refresh the staged impact review first' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function dayling_private.dayling_impact_guard() from public,anon,authenticated;
create trigger dayling_impact_release before update of live on dayling_private.beta_settings
 for each row execute function dayling_private.dayling_impact_guard();
