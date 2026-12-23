// Read-only smoke test. No login, email request, account creation or account data.
import {createClient} from '@supabase/supabase-js'
import {loadEnv} from 'vite'
import assert from 'node:assert/strict'
const env=loadEnv('production',process.cwd(),'VITE_')
const url=env.VITE_SUPABASE_URL
const key=env.VITE_SUPABASE_PUBLISHABLE_KEY
assert(/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url),'Expected a hosted Supabase URL')
assert(/^sb_publishable_/.test(key),'Expected a publishable API key')
const s=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}})
const settings=await fetch(new URL('/auth/v1/settings',url),{headers:{apikey:key},redirect:'error',signal:AbortSignal.timeout(12000)})
assert.equal(settings.status,200,'Auth service was unavailable')
const options=await settings.json()
assert.equal(options.external.email,true,'Email sign-in is unavailable')
console.log('Authentication service connected, email provider enabled.')
const {status,error}=await s.rpc('dayling_exchange',{expected:0,patch:{},expected_owner:null}).abortSignal(AbortSignal.timeout(12000))
assert([401,403].includes(status)&&error?.code==='42501','Unexpected guest permissions or RPC availability. Check the migration.')
console.log('Data API connected. Guest synchronization denied as expected.')
