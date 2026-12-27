-- iPhone Safari verifies entry and a working home screen installation.
-- Only the installed iPhone app requires the online learning checks.
-- Neither Android surface nor any automated or service requirement changes.
-- Apply only before first release and only over the two reviewed predecessors.
do $check$
begin
 if exists(select from dayling_private.beta_settings where live is not null)
  or not exists(select from pg_proc where oid='dayling_private.dayling_impact_ready(jsonb)'::regprocedure
    and not prosecdef and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex') in (
     '0f2f73c202c2a031d677839d2c454b340a859b775c03bd51839a6204adf8fd9d',
     '02388e07dc15ccf709b67cfc63d91e25a903b1b2249ba82077e4722565e0bcfb'))
 then raise exception 'Unexpected release state or device rules'; end if;
end $check$;

create or replace function dayling_private.dayling_impact_ready(proof jsonb)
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
  "auth":["signIn","resume","offline","siteAccess","homeScreen","external-mail","two-device-online"]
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
 if proof->>'deviceChecks'='full' then
  return coalesce(not (proof ? 'impact') and proof->'safariEntry'=case
   when proof->'devices' ? 'iphone-browser' then '["siteAccess","homeScreen"]'::jsonb else '[]'::jsonb end,false);
 end if;
 if (proof->>'deviceChecks'='impact' and not (proof ? 'safariEntry') and jsonb_typeof(plan)='object'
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
   excluded:=core||'["silentMedia","siteAccess","homeScreen","external-mail","two-device-online"]'::jsonb;
   continue;
  end if;
  if area is null or not (effects ? area) then return false; end if;
  excluded:=excluded||(effects->area);
 end loop;
 if exists(select from jsonb_array_elements_text(plan->'services') t(k) where excluded ? k) then return false; end if;
 for name in select jsonb_array_elements_text(phones) loop
  item:=plan->'devices'->name;
  required:=case name
   when 'iphone-browser' then '["siteAccess","homeScreen"]'::jsonb
   when 'iphone-installed' then (core-'offline')||'["silentMedia"]'::jsonb
   else core end;
  if (jsonb_typeof(item->'current')='array' and jsonb_typeof(item->'reused')='array'
   and jsonb_typeof(item->'missing')='array') is not true then return false; end if;
  combined:=(item->'current')||(item->'reused')||(item->'missing');
  -- The owner accepted just the unobserved hint on the two Galaxy
  -- surfaces in this one build. It is never a current or inherited pass.
  if item ? 'ownerWaived' then
   if (name in ('android-browser','android-installed')
     and proof->>'policy'='dayling-all-v3'
     and proof->>'candidateId'='556be4773abc1c2c1092c081d66820ef24dbfdc525f0119316e1c1b3c588c9d9'
     and proof->'release'='{"id":"c9dbb4d62a63df0008d2ab58f0bee86fe765d9b9e6960b9b5db987eb5363dc2b","app":"v1.0.0","scope":"all","commit":"0af98ca04771265f76553f822a63f3b077ef5b74","content":"2026.12.26.305"}'::jsonb
     and plan->>'from'='76be097cdc792660bf8715004367b2523d6ba02538d4144ef045a9f28b5251ad'
     and plan->>'id'='a96ccc6e0383b0b3576bfd6196f816e09ff2db371ee370b65268ba1db385f23d'
     and plan->'areas'='["hints"]'::jsonb
     and item='{"current":[],"reused":["signIn","study","listening","retryMic","deniedMic","typedFallback","resume","offline"],"missing":[],"ownerWaived":["hints"]}'::jsonb
   ) is not true then return false; end if;
   combined:=combined||(item->'ownerWaived');
  end if;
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
