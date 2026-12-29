import {createClient} from '@supabase/supabase-js'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {permissionShape,sameRelease} from '../../src/beta/release.ts'
import {Stop,requireThat,fingerprint} from './vault.mjs'

export const check='https://check.dayling-study.workers.dev'
export const live='https://beta.dayling-study.workers.dev'
const hex=v=>createHash('sha256').update(v).digest('hex')
export function target(c) {
 const {API:api,PUBLISHABLE:key,CHANNEL:channel,ORIGIN}=JSON.parse(readFileSync(c.path+'/check.jsonc','utf8')).vars
 const environment=hex(JSON.stringify({API:api,PUBLISHABLE:key}))
 requireThat(c.source.environment===environment&&c.source.preview===false&&channel==='check'&&ORIGIN===check&&
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(api)&&key?.startsWith('sb_publishable_')&&c.release.scope==='all','configuration')
 return {api,key,release:c.release,environment,binding:hex('dayling/check/v1/'+api)}
}
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s)
const validToken=t=>typeof t==='string'&&t.length>=10&&t.length<8192&&!/\s/.test(t)
const httpOptions=()=>({cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)})
export function official(t,network=fetch) {
 const guarded=async(input,init={})=>{
  const url=new URL(input instanceof Request?input.url:input)
  requireThat(url.origin===t.api&&url.pathname.startsWith('/auth/v1/'),'configuration')
  return network(input,{...init,...httpOptions()})
 }
 const service=createClient(t.api,t.key,{auth:{
  persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'dayling.qa.ephemeral'
 },global:{fetch:guarded}})
 return service.auth
}

const transient=status=>status===408||status===429||status>=500
const needsLogin=error=>[400,401,403,422].includes(error?.status)||['session_not_found','refresh_token_not_found','refresh_token_already_used','session_expired'].includes(error?.code)
const failAuth=e=>{throw new Stop(needsLogin(e)?'reauthentication':'network')}
function identity(s){
 requireThat(s?.user?.email_confirmed_at&&uuid(s.user.id)&&validToken(s.refresh_token)&&validToken(s.access_token),'reauthentication')
 // The unsigned claims are consistency fields only. The Auth server and both
 // independent access gates below remain authoritative.
 let claims
 try{claims=JSON.parse(Buffer.from(s.access_token.split('.')[1],'base64url'))}catch{throw new Stop('reauthentication')}
 requireThat(claims.sub===s.user.id&&uuid(claims.session_id)&&claims.role==='authenticated'&&Number.isSafeInteger(claims.exp),'identity')
 requireThat(claims.exp*1000>Date.now()+120000,'reauthentication')
 return {owner:s.user.id,session:claims.session_id}
}
function fromRefresh(record,t){
 requireThat(record&&record.version===1&&record.environment===t.environment&&fingerprint.test(t.environment)&&
  uuid(record.owner)&&uuid(record.session)&&validToken(record.refresh),'reauthentication')
 return record
}
function sameIdentity(who,record){
 requireThat(record.owner===who.owner&&record.session===who.session,'identity')
}
async function access(t,s,who,auth,network){
 const whoami=await auth.getUser(s.access_token)
 if(whoami.error)failAuth(whoami.error)
 requireThat(whoami.data?.user?.id===who.owner&&whoami.data.user.email_confirmed_at,'identity')
 const headers={Authorization:'Bearer '+s.access_token}
 const res=await network(check+'/api/access',{...httpOptions(),headers})
 if(res.status===401)throw new Stop('reauthentication')
 if(res.status===403)throw new Stop('revoked')
 requireThat(res.status===200,'network')
 const rule=await res.json()
 requireThat(permissionShape(rule,'check')&&rule.admin===false&&rule.channel==='check'&&
  rule.user===who.owner&&rule.session===who.session,'permission')
 requireThat(rule.release&&sameRelease(rule.release,t.release),'edition')
 const prod=await network(live+'/api/access',{...httpOptions(),headers})
 await prod.body?.cancel()
 requireThat(!transient(prod.status),'network')
 requireThat(prod.status===403,'production-gate')
 const admin=await network(t.api+'/rest/v1/rpc/dayling_invites',{...httpOptions(),method:'POST',
  headers:{...headers,apikey:t.key,'Content-Type':'application/json'},body:JSON.stringify({op:'list'})})
 if(admin.status!==403){await admin.body?.cancel();throw new Stop(transient(admin.status)?'network':'admin-gate')}
 requireThat((await admin.json()).code==='42501','admin-gate')
 return {check:200,production:403,admin:403,dictionary:rule.dictionary===true}
}
// Only one isolated browser sign-in can enroll. No import from the default
// Chrome profile. No impersonation API, OTP API, service role or offline lease.
export async function authorize(t,store,initial,work,{auth=official(t),network=fetch,renew=false}={}){
 let next,previous,session
 try{
  previous=store.read()
  if(initial){
   requireThat(!previous||renew,'already-connected')
   session=initial
  }else{
   const saved=fromRefresh(previous,t)
   const {data,error}=await auth.refreshSession({refresh_token:saved.refresh})
   if(error)failAuth(error)
   session=data?.session
  }
  const who=identity(session)
  if(previous){
   if(initial)requireThat(who.owner===previous.owner,'identity')
   else sameIdentity(who,previous)
  }
  next={version:1,environment:t.environment,...who,refresh:session.refresh_token}
  // Rotate atomically before any further request. A temporary network failure
  // must not lose the only valid refresh token. No action is allowed yet.
  if(previous&&!initial)store.save(next)
  const gates=await access(t,session,who,auth,network)
  if(initial)store.save(next)
  return await work(session,gates)
 }catch(e){
  if(previous&&!initial&&e instanceof Stop&&['revoked','reauthentication','identity','permission','production-gate','admin-gate'].includes(e.code))store.remove()
  if(e instanceof Stop)throw e
  throw new Stop('network-or-client')
 }finally{session=next=previous=initial=undefined}
}
