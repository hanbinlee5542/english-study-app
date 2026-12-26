import {test,expect} from 'vitest'
import {handleCode,type Runtime} from '../supabase/functions/dayling-code/handler'

const id='c441e9ad-8871-4425-837f-1fa40e844230'
const sid='f36b063b-d442-478d-9866-003f17757647'
const email='person@example.test'
const channel='check'
const token='00000123'
const access='test.'+btoa(JSON.stringify({session_id:sid})).replace(/=/g,'')+'.test'
function server(opts:{approved?:boolean,unready?:boolean,failed?:boolean,refused?:boolean,expired?:boolean,invalid?:boolean}={},channel:'check'|'beta'='check'){
 const events:string[]=[]
 const outgoing:Record<string,unknown>[]=[]
 const tasks:Promise<void>[]=[]
 const reports:[string,number][]=[]
 let stage='empty',challenge=''
 const config={supabase:'https://example.supabase.co',admin:'private-test',client:'public-test',sender:'example@example.test',mailKey:opts.unready?'':'test-key'}
 const rt:Runtime={config,report:(s,c)=>reports.push([s,c]),background:p=>tasks.push(p),send:async(url,init)=>{
  const body=JSON.parse(init.body as string)
  const headers=new Headers(init.headers)
  expect(init.redirect).toBe('error')
  if(url==='https://api.brevo.com/v3/smtp/email'){
   expect(headers.has('authorization')).toBe(false)
   expect(headers.get('api-key')).toBe('test-key')
   outgoing.push(body)
   return Response.json({messageId:'m'},{status:opts.failed?429:201})
  }
  expect(url.startsWith(config.supabase+'/')).toBe(true)
  expect(headers.has('api-key')).toBe(false)
  if(url.endsWith('/verify')){
   expect(headers.get('apikey')).toBe('public-test')
   expect(body).toMatchObject({type:'email',email})
   events.push('verify')
   if(opts.invalid||body.token!==token)return Response.json({error:'OTP invalid for '+email},{status:403})
   return Response.json({access_token:access,refresh_token:'rt',expires_in:3600,user:{id,email,email_confirmed_at:'2026-12-24',private:'must stay private'}})
  }
  expect(headers.get('apikey')).toBe('private-test')
  if(url.endsWith('generate_link')){
   expect(body).toEqual({type:'magiclink',email})
   events.push('generate')
   return Response.json({email,email_otp:token,action_link:'do-not-send',hashed_token:'do-not-send'})
  }
  expect(url).toBe(config.supabase+'/rest/v1/rpc/dayling_code')
  events.push(body.op)
  if(!opts.approved||body.inbox!==email||body.channel_name!==channel)return Response.json('denied')
  if(body.op==='begin'){
   challenge=body.challenge
   stage='reserved'
   return Response.json(stage)
  }
  if(body.challenge!==challenge||stage==='active')return Response.json('denied')
  if(body.op==='try'){
    return Response.json(opts.expired||stage!=='ready'?'expired':'verify')
  }
  if(body.op==='activate'){
    expect(body.who).toBe(id)
    expect(body.sid).toBe(sid)
    stage=opts.refused?'denied':'active'
    return Response.json(stage)
  }
  stage=body.op
  return Response.json(stage)
 }}
 const post=(payload:object)=>handleCode(new Request('https://broker.invalid/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}),rt)
 const ask=async()=>{
   const response=await post({action:'request',email:'  Person@EXAMPLE.test  ',channel,sender:'ignored@example.test',html:'untrusted'})
   expect(response.status).toBe(202)
   expect(response.headers.get('Cache-Control')).toContain('no-store')
   const entry=await response.json()
   expect(Object.keys(entry).sort()).toEqual(['challenge','retryAfter'])
   expect(entry.challenge).toHaveLength(36)
   expect(entry.retryAfter).toBe(60)
   await Promise.all(tasks)
   return entry.challenge as string
 }
 const verify=(challenge:string,code:string=token)=>post({action:'verify',email,token:code,challenge,channel})
 return {ask,verify,post,events,outgoing,reports}
}

test('T03 returns the same challenge shape for a denied inbox without invoking Auth or mail',async()=>{
 const s=server({})
 const challenge=await s.ask()
 expect(s.events).toEqual(['begin'])
 expect(s.outgoing).toEqual([])
 expect((await s.verify(challenge)).status).toBe(400)
})
test('T03 keeps the test and official invitations distinct without a beta label',async()=>{
 for(const channel of ['check','beta'] as const){
  const s=server({approved:true},channel)
  await s.ask()
  expect(s.outgoing).toHaveLength(1)
  expect(s.outgoing[0].subject).toBe(channel==='check'?'Dayling 시험 환경 로그인 인증번호':'Dayling 하루 영어 로그인 인증번호')
  expect(JSON.stringify(s.outgoing[0])).not.toMatch(/베타|A2까지|준비 중/)
 }
})
test('T03 delivers a single code and never forwards the internal link or another recipient',async()=>{
 const s=server({approved:true})
 const challenge=await s.ask()
 expect(s.events).toEqual(['begin','generate','ready'])
 expect(s.outgoing).toHaveLength(1)
 expect(s.outgoing[0].to).toEqual([{email}])
 const mail=JSON.stringify(s.outgoing[0])
 expect(mail).toContain(token)
 expect(mail).not.toMatch(/do-not-send|untrusted|ignored@example|test-key|private-test/)
 const signed=await s.verify(challenge)
 expect(signed.status).toBe(200)
 const session=await signed.json()
 expect(session.session.user.id).toBe(id)
 expect(JSON.stringify(session)).not.toMatch(/private|test-key|do-not-send|00000123/)
 expect((await s.verify(challenge)).status).toBe(400)
 expect(s.events.filter(e=>e==='verify')).toHaveLength(1)
 expect(s.reports).toEqual([])
})
test('T03 & T12 rejects expired, wrong and revoked-before-activation codes without disclosing a session',async()=>{
 for(const change of [{expired:true},{refused:true},{invalid:true}]){
  const s=server({approved:true,...change})
  const r=await s.verify(await s.ask())
  expect(r.status).toBe(400)
  expect(await r.json()).toEqual({error:'invalid_or_expired'})
 }
 const s=server({approved:true,failed:true})
 const r=await s.verify(await s.ask())
 expect(r.status).toBe(400)
 expect(s.events).toEqual(['begin','generate','limited','try'])
 expect(s.reports).toEqual([['mail',429]])
})
test('T12 mail setup checks, invalid bodies and missing keys cannot trigger email',async()=>{
 const s=server({approved:true})
 expect((await s.post({action:'status'})).status).toBe(200)
 const unready=server({unready:true})
 expect((await unready.post({action:'request',email,channel})).status).toBe(503)
 expect((await s.post({action:'request',email:'bad',channel})).status).toBe(400)
 expect((await s.post({action:'request',email,channel:'trial'})).status).toBe(400)
 expect((await s.post({action:'request',email:'a'.repeat(2049),channel})).status).toBe(413)
 expect(s.events).toEqual(['status'])
 expect(s.outgoing).toHaveLength(0)
 expect(unready.events).toEqual([])
})
