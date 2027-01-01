// The caller may reserve one invitation as the live operator. The API never
// accepts a subject, a link or a list of recipients from a browser.
export type InviteRuntime={
 config:{supabase:string,client:string,admin:string,sender:string,mailKey:string}
 send:(url:string,init:RequestInit)=>Promise<Response>
}
type Delivery='accepted'|'failed'|'unknown'
const live='https://beta.dayling-study.workers.dev'
const brevo='https://api.brevo.com/v3/smtp/email'
const message=[
 'Dayling 하루 영어에 초대했어요.',
 '아래 주소를 열고 영어 공부를 시작해 보세요.',
 live+'/',
 '',
 '휴대폰에 설치하려면 로그인 전에 홈 화면에 추가해 주세요.',
 '• 아이폰은 Safari의 공유 메뉴에서 ‘홈 화면에 추가’를 선택해요.',
 '• 갤럭시는 Chrome의 ⋮ 메뉴에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택해요.',
 '다른 앱 안에서 열렸다면 주소를 복사해 Safari 또는 Chrome에서 열어 주세요.',
 '',
 '홈 화면의 Dayling 아이콘이나 위 링크를 열고 이 초대장을 받은 이메일 주소를 입력해 주세요.',
 '‘인증번호 받기’를 누르고 새로 받은 번호를 앱에 입력하면 돼요.',
 '인증번호는 누구에게도 알려 주지 마세요.',
 '',
 '예상하지 못한 초대라면 이 메일을 무시해 주세요.'
].join('\n')
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
const errors=new Set(['invalid','duplicate','stale','capacity','limited','cooldown','unavailable','already'])
const maxBytes=2048
const cors={
 'Access-Control-Allow-Origin':live,
 'Access-Control-Allow-Methods':'POST, OPTIONS',
 'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
 'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'
}
function json(payload:unknown,status=200){
 return Response.json(payload,{status,headers:cors})
}
const deny=()=>json({error:'denied'},403)
const unavailable=()=>json({error:'unavailable'},503)

function mailbox(value:string){
 const [local,domain,...other]=value.split('@')
 if(value.length>254||other.length||!local||!domain||local.length>64||
    !/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+$/i.test(local)||local.startsWith('.')||local.endsWith('.')||local.includes('..'))return false
 const labels=domain.split('.')
 return labels.length>=2&&labels.every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s))
}
async function readBody(request:Request){
 if(!request.body||Number(request.headers.get('content-length'))>maxBytes)return null
 const reader=request.body.getReader()
 const bytes=new Uint8Array(maxBytes)
 let length=0
 for(;;){
  const {value,done}=await reader.read()
  if(done)break
  if(value.byteLength+length>maxBytes){
   void reader.cancel().catch(()=>{})
   return null
  }
  bytes.set(value,length)
  length+=value.byteLength
 }
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,length)))
}
function parse(input:unknown){
 if(!input||typeof input!=='object'||Object.keys(input).length!==4)return
 const {op,inbox,expected_generation,request_id}=input as Record<string,unknown>
 if(op!=='enroll'&&op!=='restore'&&op!=='resend')return
 if(typeof inbox!=='string'||!mailbox(inbox.trim())||typeof request_id!=='string'||!uuid.test(request_id))return
 if(op==='enroll'?expected_generation!==null:
    typeof expected_generation!=='number'||!Number.isInteger(expected_generation)||expected_generation<1||expected_generation>2147483647)return
 return {op,inbox:inbox.trim().toLowerCase(),expected_generation,request_id}
}
function post(rt:InviteRuntime,url:string,headers:Record<string,string>,body:unknown,ms:number){
 return rt.send(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},
  redirect:'error',signal:AbortSignal.timeout(ms),body:JSON.stringify(body)})
}

async function dispatch(rt:InviteRuntime,address:string):Promise<Delivery>{
 const {sender,mailKey}=rt.config
 try{
  const r=await post(rt,brevo,{'api-key':mailKey,accept:'application/json'},{
   sender:{name:'Dayling',email:sender},to:[{email:address}],
   subject:'Dayling 하루 영어에 초대했어요',textContent:message
  },8000)
  if(!r.ok)return r.status>=400&&r.status<500&&r.status!==408?'failed':'unknown'
  const reply=await r.json()
  return typeof reply?.messageId==='string'&&reply.messageId.trim()?'accepted':'unknown'
 }catch{
  // A network timeout can follow acceptance. Never send again automatically.
  return 'unknown'
 }
}
async function finish(rt:InviteRuntime,request_id:string,result:Delivery){
 const {supabase,admin}=rt.config
 const headers:Record<string,string>={apikey:admin}
 if(!admin.startsWith('sb_'))headers.Authorization='Bearer '+admin
 try{
  const r=await post(rt,supabase+'/rest/v1/rpc/dayling_finish_invite',headers,{request_id,result},4000)
  return r.ok&&await r.json()===true
 }catch{return false}
}

export async function handleInvitation(req:Request,rt:InviteRuntime):Promise<Response>{
 if(req.headers.get('origin')!==live||new URL(req.url).search)return deny()
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 if(req.method!=='POST')return json({error:'method'},405)
 const auth=req.headers.get('authorization')
 // Format check only. Supabase validates the JWT and the RPC checks the
 // current session, generation, channel and operator role inside the lock.
 if(!auth||auth.length>8192||!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth))return deny()
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??''))return json({error:'format'},415)
 const input=parse(await readBody(req).catch(()=>null))
 if(!input)return json({error:'invalid'})
 const {supabase,client,admin,mailKey,sender}=rt.config
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(supabase)||!client||!admin||client===admin||!mailKey||!mailbox(sender))return unavailable()
 let reservation
 try{
  const r=await post(rt,supabase+'/rest/v1/rpc/dayling_reserve_invite',{apikey:client,Authorization:auth},input,5000)
  if(r.status===401||r.status===403)return deny()
  const body=await r.json()
  if(body?.code==='42501')return deny()
  if(!r.ok)return unavailable()
  if(errors.has(body?.error))return json({error:body.error})
  if(body?.send!==true||body.request_id!==input.request_id||body.address!==input.inbox)return unavailable()
  reservation=body
 }catch{return unavailable()}
 const status=await dispatch(rt,reservation.address)
 const saved=await finish(rt,reservation.request_id,status)
 return json({status:saved?status:'unknown'})
}
