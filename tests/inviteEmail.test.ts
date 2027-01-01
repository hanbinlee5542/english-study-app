import {expect,it} from 'vitest'
import {handleInvitation,type InviteRuntime} from '../supabase/functions/dayling-invite/handler'

const origin='https://beta.dayling-study.workers.dev'
const endpoint='https://project.supabase.co'
const path='/functions/v1/dayling-invite'
const rpc=endpoint+'/rest/v1/rpc/'
const brevo='https://api.brevo.com/v3/smtp/email'
const token='Bearer mock.operator.token'
const email='friend+one@example.test'
const request_id='67af4420-8923-4fa7-96df-00c5492d67ef'
const input={op:'enroll',inbox:' Friend+One@example.test ',expected_generation:null,request_id}
const grant={send:true,address:email,request_id}
type Mock={reserve?:()=>Response,dispatch?:()=>Response,finish?:()=>Response,legacy?:boolean}

function local(options:Mock={}){
 const calls:{url:string,headers:Headers,body:Record<string,unknown>,options:RequestInit}[]=[]
 const config={supabase:endpoint,client:'sb_publishable_dry',admin:options.legacy?'dry.admin.token':'sb_secret_dry',
  sender:'sender@example.test',mailKey:'brevo-dry'}
 const rt:InviteRuntime={config,send:async(url,init)=>{
  calls.push({url,headers:new Headers(init.headers),body:JSON.parse(String(init.body)),options:init})
  if(url===rpc+'dayling_reserve_invite')return options.reserve?.()??Response.json(grant)
  if(url===brevo)return options.dispatch?.()??Response.json({messageId:'private-id'},{status:201})
  if(url===rpc+'dayling_finish_invite')return options.finish?.()??Response.json(true)
  throw Error('Unexpected request')
 }}
 const ask=(payload:unknown=input,headers:Record<string,string>={})=>handleInvitation(new Request(endpoint+path,{
  method:'POST',headers:{origin,authorization:token,'content-type':'application/json',...headers},
  body:JSON.stringify(payload)
 }),rt)
 return {ask,calls,rt}
}

it('sends only the locked recipient a fixed invitation and isolates operator, Brevo and finish credentials',async()=>{
 const {ask,calls}=local()
 const reply=await ask()
 expect(reply.status).toBe(200)
 expect(reply.headers.get('Access-Control-Allow-Origin')).toBe(origin)
 expect(reply.headers.get('Cache-Control')).toContain('no-store')
 expect(await reply.json()).toEqual({status:'accepted'})
 expect(calls.map(c=>c.url)).toEqual([rpc+'dayling_reserve_invite',brevo,rpc+'dayling_finish_invite'])
 const [reserve,mail,finish]=calls
 expect(reserve.body).toEqual({...input,inbox:email})
 expect(reserve.headers.get('authorization')).toBe(token)
 expect(reserve.headers.get('apikey')).toBe('sb_publishable_dry')
 expect(reserve.headers.has('api-key')).toBe(false)
 expect(mail.headers.get('api-key')).toBe('brevo-dry')
 expect(mail.headers.has('apikey')).toBe(false)
 expect(mail.headers.has('authorization')).toBe(false)
 expect(mail.body.to).toEqual([{email}])
 expect(mail.body.sender).toEqual({name:'Dayling',email:'sender@example.test'})
 expect(mail.body.htmlContent).toBeUndefined()
 expect(mail.body.textContent).toContain(origin+'/')
 for(const word of ['아이폰','갤럭시','Chrome','Safari','홈 화면에 추가','초대장을 받은 이메일','인증번호 받기'])
  expect(mail.body.textContent).toContain(word)
 expect(String(mail.body.textContent)).not.toMatch(/check\.|[0-9]{6}|@|dry|mock|private-id/)
 expect(finish.headers.get('apikey')).toBe('sb_secret_dry')
 expect(finish.headers.has('authorization')).toBe(false)
 expect(finish.headers.has('api-key')).toBe(false)
 expect(finish.body).toEqual({request_id,result:'accepted'})
 for(const call of calls){
  expect(call.options.method).toBe('POST')
  expect(call.options.redirect).toBe('error')
  expect(call.options.signal).toBeInstanceOf(AbortSignal)
 }
})

it('preflights only the live browser, rejects invalid input before reserving or sending',async()=>{
 const {ask,calls,rt}=local()
 const options=(source:string)=>handleInvitation(new Request(endpoint+path,{method:'OPTIONS',headers:{origin:source}}),rt)
 const preflight=await options(origin)
 expect(preflight.status).toBe(204)
 expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(origin)
 expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('x-client-info')
 expect((await options('https://check.dayling-study.workers.dev')).status).toBe(403)
 expect((await ask(input,{origin:'https://test.invalid'})).status).toBe(403)
 expect((await ask(input,{authorization:''})).status).toBe(403)
 expect((await ask(input,{'content-type':'text/plain'})).status).toBe(415)
 for(const bad of [null,{},'a'.repeat(3000),{...input,inbox:'test@test'},
    {...input,inbox:'first@example.test,other@example.test'},{...input,inbox:'a..b@example.test'},
    {...input,inbox:'receiver@example..test'},{...input,inbox:'receiver@example.test'+String.fromCharCode(10)+'BCC: other@example.test'},
    {...input,op:'resend'},{...input,expected_generation:2},{...input,request_id:'not-a-uuid'},{...input,op:'list'},
    {...input,htmlContent:'x'},{...input,to:['second@example.test']}])
  expect(await (await ask(bad)).json()).toEqual({error:'invalid'})
 rt.config.mailKey=''
 expect((await ask()).status).toBe(503)
 expect(calls).toEqual([])
})

it('honors the database decision on role, generation, quota and idempotency before contacting Brevo',async()=>{
 for(const status of [401,403,400]){
  const {ask,calls}=local({reserve:()=>Response.json({code:'42501',message:'private'},{status})})
  const response=await ask()
  expect(response.status).toBe(403)
  expect(await response.json()).toEqual({error:'denied'})
  expect(calls.length).toBe(1)
 }
 for(const error of ['invalid','stale','duplicate','already','capacity','limited','cooldown','unavailable']){
  const {ask,calls}=local({reserve:()=>Response.json({error,message:'private'})})
  expect(await (await ask()).json()).toEqual({error})
  expect(calls.length).toBe(1)
 }
 for(const body of [null,{}, {...grant,address:'different@example.test'}, {...grant,request_id:crypto.randomUUID()}, {...grant,send:false}]){
  const {ask,calls}=local({reserve:()=>Response.json(body)})
  expect((await ask()).status).toBe(503)
  expect(calls.length).toBe(1)
 }
 let reserved=false
 const {ask,calls}=local({reserve:()=>{
  if(reserved)return Response.json({error:'already'})
  reserved=true
  return Response.json(grant)
 }})
 const responses=await Promise.all([ask(),ask()])
 expect(await Promise.all(responses.map(r=>r.json()))).toEqual(expect.arrayContaining([{error:'already'},{status:'accepted'}]))
 expect(calls.filter(c=>c.url===brevo)).toHaveLength(1)
})

it('keeps registration after rejection, does not auto-retry on ambiguous delivery or failed status persistence',async()=>{
 for(const result of ['failed','unknown'] as const){
  const providers=result==='failed'?[()=>new Response('detail',{status:429}),()=>new Response('detail',{status:400})]:
    [()=>{throw new DOMException('network error','TimeoutError')},()=>new Response('unreported',{status:503}),
     ()=>Response.json({}),()=>new Response('not JSON',{status:201})]
  for(const dispatch of providers){
   const {ask,calls}=local({dispatch,legacy:true})
   const r=await ask()
   expect(r.status).toBe(200)
   expect(await r.json()).toEqual({status:result})
   expect(calls).toHaveLength(3)
   expect(calls[2].body).toEqual({request_id,result})
   expect(calls[2].headers.get('authorization')).toBe('Bearer dry.admin.token')
  }
 }
 for(const finish of [()=>Response.json(false),()=>{throw Error('timeout')} ]){
  const {ask,calls}=local({finish})
  expect(await (await ask()).json()).toEqual({status:'unknown'})
  expect(calls.filter(c=>c.url===brevo)).toHaveLength(1)
 }
})

it('resends and restores only by explicit request with an existing generation',async()=>{
 for(const op of ['resend','restore']){
  const {ask,calls}=local()
  const payload={...input,op,expected_generation:3}
  expect(await (await ask(payload)).json()).toEqual({status:'accepted'})
  expect(calls[0].body).toEqual({...payload,inbox:email})
  expect(calls.filter(c=>c.url===brevo)).toHaveLength(1)
 }
})
