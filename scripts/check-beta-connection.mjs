// Anonymous transport and mail configuration check only. Does not create
// users, request a sign-in, register any invitation, or send an email.
import {loadEnv} from 'vite'
import assert from 'node:assert/strict'
const env=loadEnv('production',process.cwd(),'VITE_')
const host=env.VITE_SUPABASE_URL
const key=env.VITE_SUPABASE_PUBLISHABLE_KEY
assert(/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(host)&&key.startsWith('sb_publishable_'),'Check the public Supabase configuration')
async function post(path,body){
 return fetch(new URL(path,host),{method:'POST',headers:{'content-type':'application/json',apikey:key},
  redirect:'error',body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
}
const probe=await post('/functions/v1/dayling-code',{action:'status'})
const info=await probe.json().catch(()=>null)
console.log('Mail edge status',probe.status,info?.ready===true?'configured':info?.error==='offline'?'secrets incomplete':'not ready')
for (const [api,args] of [
 ['dayling_access',{target:'beta'}],['dayling_access',{target:'check'}],
 ['dayling_invites',{op:'list'}],
 ['dayling_code',{op:'status',inbox:'service@example.invalid',channel_name:'beta',challenge:crypto.randomUUID()}],
 ['dayling_exchange',{expected:0,patch:{},expected_owner:null}],
 ['dayling_exchange_page',{expected:0,patch:{},expected_owner:null,after_key:null}]
]){
 const r=await post('/rest/v1/rpc/'+api,args)
 const body=await r.json().catch(()=>null)
 assert([401,403].includes(r.status)&&body?.code==='42501','Guest RPC must be denied: '+api+' ('+r.status+')')
 console.log('Guest denied:',api,r.status)
}
if(!probe.ok||info?.ready!==true)process.exitCode=2
