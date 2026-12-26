// This module is server-only. No user-supplied subject, sender, recipient list,
// URL or HTML can reach the provider. Supabase Auth generates the numeric code.
type Config = {
  supabase: string
  admin: string
  client: string
  sender: string
  mailKey: string
}
export type Runtime = {
  config: Config
  send: (url:string, init:RequestInit)=>Promise<Response>
  background: (p: Promise<void>) => void
  report: (stage:string, status:number)=>void
}
type Target = 'check'|'beta'
type Attempt = {email:string,channel:Target,id:string}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const mailbox=(s:string)=>s.length<=254 && /^[^@\s\u0000-\u001f<>]+@[^@\s\u0000-\u001f<>]+\.[^@\s\u0000-\u001f<>]+$/.test(s)
const otp=/^\d{6,10}$/
function json(payload:unknown,status=200){
 return Response.json(payload,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}
function sessionId(jwt:string):string|null{
 // Read only an access token obtained from this project's Auth /verify
 // response. Auth sessions, confirmed email and user id are checked again
 // in SQL. Client-provided bearer tokens are never decoded here.
 const part=jwt.split('.')[1]?.replaceAll('-','+').replaceAll('_','/')
 if(!part)return null
 try{
  const id=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'='))).session_id
  return typeof id==='string'&&uuid.test(id)?id:null
 }catch{return null}
}
function configured(c:Config){
 return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.supabase)&&!!c.client&&!!c.admin&&!!c.mailKey&&mailbox(c.sender)
}
function headers(key:string){
 const h:Record<string,string>={'Content-Type':'application/json',apikey:key}
 if(!key.startsWith('sb_'))h.Authorization='Bearer '+key
 return h
}

class ProviderError extends Error{
 constructor(readonly stage:string,readonly status:number){super('Provider unavailable')}
}
async function post(rt:Runtime,url:string,h:Record<string,string>,body:unknown,stage:string){
 const r=await rt.send(url,{method:'POST',headers:h,redirect:'error',signal:AbortSignal.timeout(10000),body:JSON.stringify(body)})
 if(!r.ok)throw new ProviderError(stage,r.status)
 return r.json()
}
async function control(rt:Runtime,a:Attempt,op:string,who:string|null=null,sid:string|null=null){
 const c=rt.config
 return post(rt,c.supabase+'/rest/v1/rpc/dayling_code',headers(c.admin),{
  op,inbox:a.email,channel_name:a.channel,challenge:a.id,who,sid
 },'permission')
}
function failure(rt:Runtime,error:unknown){
 if(error instanceof ProviderError)rt.report(error.stage,error.status)
 else rt.report('network',0)
}
async function deliver(rt:Runtime,a:Attempt){
 let reserved=false
 try{
  if(await control(rt,a,'begin')!=='reserved')return
  reserved=true
  const c=rt.config
  const data=await post(rt,c.supabase+'/auth/v1/admin/generate_link',headers(c.admin),{
    type:'magiclink',email:a.email
  },'generate')
  const code=data.email_otp
  if(typeof code!=='string'||!otp.test(code)||data.email?.trim().toLowerCase()!==a.email)throw new ProviderError('invalid_challenge',0)
  const note=a.channel==='check'?'Dayling 시험 환경':'Dayling 하루 영어'
  await post(rt,'https://api.brevo.com/v3/smtp/email',{'Content-Type':'application/json','api-key':c.mailKey,accept:'application/json'},{
   sender:{name:'Dayling',email:c.sender},to:[{email:a.email}],
   subject:note+' 로그인 인증번호',
   textContent:note+'에 로그인하려면 앱에 아래 숫자를 입력해 주세요.\n\n'+code+'\n\n요청한 기기에서 10분 이내에 한 번만 사용할 수 있어요. 누구에게도 인증번호를 알려 주지 마세요. 직접 요청하지 않았다면 이 메일을 무시해 주세요.'
  },'mail')
  await control(rt,a,'ready')
 }catch(error){
  failure(rt,error)
  if(reserved)await control(rt,a,error instanceof ProviderError&&error.status===429?'limited':'failed').catch(()=>{})
 }
}
const rejected=()=>json({error:'invalid_or_expired'},400)
async function verify(rt:Runtime,a:Attempt,token:string){
 const c=rt.config
 const decision=await control(rt,a,'try')
 if(decision==='limited')return json({error:'limit'},429)
 if(decision!=='verify')return rejected()
 let userData
 try{
  userData=await post(rt,c.supabase+'/auth/v1/verify',headers(c.client),{type:'email',email:a.email,token},'verify')
 }catch(error){
  if(error instanceof ProviderError&&error.status!==429&&error.status>=400&&error.status<500)return rejected()
  throw error
 }
 const {access_token,refresh_token,expires_at,expires_in,user}=userData
 if(user?.email?.trim().toLowerCase()!==a.email||!uuid.test(user.id)||!user.email_confirmed_at||user.is_anonymous||
   typeof access_token!=='string'||!refresh_token||!Number.isFinite(expires_in))return rejected()
 const sid=sessionId(access_token)
 if(!sid||await control(rt,a,'activate',user.id,sid)!=='active')return rejected()
 // No admin credential, provider response or other inbox information leaves this boundary.
 return json({session:{access_token,refresh_token,expires_at,expires_in,token_type:'bearer',user:{
  id:user.id,email:a.email,email_confirmed_at:user.email_confirmed_at,aud:user.aud,role:user.role
 }}})
}

export async function handleCode(req:Request,rt:Runtime):Promise<Response>{
 if(req.method!=='POST')return json({error:'method'},405)
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return json({error:'format'},415)
 if(Number(req.headers.get('content-length'))>2048)return json({error:'size'},413)
 let input
 try{
  const text=await req.text()
  if(text.length>2048)return json({error:'size'},413)
  input=JSON.parse(text)
 }catch{return json({error:'format'},400)}
 if(!configured(rt.config))return json({error:'offline'},503)
 // The reachability probe uses a fixed invalid operation and never sends mail.
 if(input?.action==='status'){
  try{
   const ok=await control(rt,{id:crypto.randomUUID(),channel:'check',email:'service@example.invalid'},'status')==='denied'
   return json({ready:ok},ok?200:503)
  }catch{return json({ready:false},503)}
 }
 const email=typeof input?.email==='string'?input.email.trim().toLowerCase():''
 const channel=input?.channel
 if(!mailbox(email)||!['check','beta'].includes(channel))return json({error:'invalid'},400)
 if(input.action==='request'){
  // Always return a new opaque challenge before the invitation lookup,
  // including for an unknown, exhausted, pending or revoked inbox.
  const id=crypto.randomUUID()
  rt.background(deliver(rt,{email,id,channel}))
  return json({challenge:id,retryAfter:60},202)
 }
 if(input.action!=='verify'||typeof input.challenge!=='string'||!uuid.test(input.challenge)||
   typeof input.token!=='string'||!otp.test(input.token))return rejected()
 try{
  return await verify(rt,{email,id:input.challenge,channel},input.token)
 }catch(error){
  failure(rt,error)
  return error instanceof ProviderError&&error.status===429?json({error:'limit'},429):json({error:'offline'},503)
 }
}
