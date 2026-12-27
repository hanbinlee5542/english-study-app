import {permissionShape,releaseShape,sameRelease,stableVersion,type Channel,type Release} from '../src/beta/release'
import {packTrack,tracksPerFile} from '../src/media/pack'
import {dictionaryTerm} from '../src/beta/dictionary'

type Environment={
 ASSETS:{fetch(request:Request):Promise<Response>}
 ORIGIN:string
 CHANNEL:Channel
 API:string
 PUBLISHABLE:string
 AZURE_TRANSLATOR_TIER?:string
 AZURE_TRANSLATOR_KEY?:string
 AZURE_TRANSLATOR_REGION?:string
 // A previously approved package may remain in place during an atomic cutover.
 RELEASES:Release[]
}

const publicFiles=new Set([
 'index.html','entry.js','entry.css','sw.js','manifest.webmanifest','mark.svg','study.svg',
 'icon-192.png','icon-512.png','icon-mask.png','apple-touch-icon.png',
 'licenses/cmudict.txt','licenses/pretendard.txt','licenses/packages.txt'
])

function protect(response:Response,api:string){
 const headers=new Headers(response.headers)
 headers.set('Cache-Control','private, no-store')
 headers.set('CDN-Cache-Control','no-store')
 headers.set('Referrer-Policy','no-referrer')
 headers.set('X-Content-Type-Options','nosniff')
 headers.set('X-Frame-Options','DENY')
 headers.set('X-Robots-Tag','noindex, nofollow, noarchive')
 headers.set('Permissions-Policy','camera=(), geolocation=(), microphone=(self), payment=()')
 headers.set('Content-Security-Policy',"default-src 'none'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' "+api+"; media-src 'self' blob:; manifest-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'")
 headers.delete('Set-Cookie')
 headers.delete('Access-Control-Allow-Origin')
 headers.delete('Link')
 return new Response(response.body,{headers,status:response.status})
}
const json=(body:unknown,status=200)=>Response.json(body,{status})
const deny=(status:number)=>json({allowed:false},status)
function asset(env:Environment,file:string){
 return env.ASSETS.fetch(new Request(env.ORIGIN+'/'+file))
}
function post(env:Environment,path:string,body:unknown,auth?:string){
 const headers:Record<string,string>={'Content-Type':'application/json',apikey:env.PUBLISHABLE}
 if(auth)headers.Authorization=auth
 // This Workers runtime supports manual redirects. Never forward a bearer
 // token or email to a second destination. Both callers reject non-2xx.
 return fetch(env.API+path,{method:'POST',redirect:'manual',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(18000)})
}
async function readSmall(request:Request){
 if(!request.body||Number(request.headers.get('content-length'))>2048)return
 const reader=request.body.getReader()
 const bytes=new Uint8Array(2048)
 let n=0
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  if(n+value.length>bytes.length){void reader.cancel();return}
  bytes.set(value,n)
  n+=value.length
 }
 try{return JSON.parse(new TextDecoder().decode(bytes.subarray(0,n)))}catch{return}
}
async function code(req:Request,env:Environment){
 if(req.method!=='POST')return deny(405)
 if(req.headers.get('origin')!==env.ORIGIN)return deny(403)
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??''))return deny(415)
 const input=await readSmall(req)
 if(!input||!['request','verify'].includes(input.action)||typeof input.email!=='string')return deny(400)
 const response=await post(env,'/functions/v1/dayling-code',{
  action:input.action,channel:env.CHANNEL,email:input.email,challenge:input.challenge,token:input.token
 })
 if(!response.ok)return deny(response.status===429?429:response.status===400?400:503)
 const value=await response.json() as {session?:{access_token?:string,refresh_token?:string},challenge?:string}
 if(input.action==='request'&&response.status===202&&value.challenge)return json({challenge:value.challenge,retryAfter:60},202)
 if(input.action==='verify'&&value.session?.access_token&&value.session?.refresh_token){
  const {access_token,refresh_token}=value.session
  return json({session:{access_token,refresh_token}})
 }
 return deny(503)
}

// The operator must verify the dedicated resource is F0 before enabling it.
// Bind the key only on the Worker. No other translator or paid fallback.
function dictionaryEnabled(env:Environment,release:Release){
 // The v1.0 client has no disclosure. Staging or rolling back its package
 // must not enable an external lookup even if the Worker already has a key.
 return stableVersion(release.app)&&!release.app.startsWith('v1.0.')&&
  env.AZURE_TRANSLATOR_TIER==='F0'&&!!env.AZURE_TRANSLATOR_KEY?.trim()
}
const dictionaryEndpoint='https://api.cognitive.microsofttranslator.com/dictionary/lookup?api-version=3.0&from=en&to=ko'
let exhaustedMonth=''
async function lookup(req:Request,env:Environment,release:Release){
 if(!dictionaryEnabled(env,release))return json({kind:'unavailable'},503)
 const input=await readSmall(req)
 if(!dictionaryTerm(input?.text)||Object.keys(input).length!==1)return deny(400)
 const month=new Date().toISOString().slice(0,7)
 if(exhaustedMonth===month)return json({kind:'quota'},429)
 const headers:Record<string,string>={
  'Content-Type':'application/json','Ocp-Apim-Subscription-Key':env.AZURE_TRANSLATOR_KEY!
 }
 if(env.AZURE_TRANSLATOR_REGION)headers['Ocp-Apim-Subscription-Region']=env.AZURE_TRANSLATOR_REGION
 const response=await fetch(dictionaryEndpoint,{
  method:'POST',headers,redirect:'manual',signal:AbortSignal.timeout(4500),
  body:JSON.stringify([{Text:input.text}])
 })
 if(response.status===429)return json({kind:'limited'},429)
 if(response.status===403){
  const body=await response.json() as {error?:{code?:number}}
  if(body?.error?.code===403001){
   exhaustedMonth=month
   return json({kind:'quota'},429)
  }
 }
 if(!response.ok)return deny(503)
 const body=await response.json() as {translations?:{displayTarget?:string}[]}[]
 const translations=body?.[0]?.translations
 if(!Array.isArray(translations))return deny(503)
 if(!translations.length)return json({kind:'missing'})
 const meanings=[...new Set(translations.flatMap(t=>{
  const term=t?.displayTarget
  return typeof term==='string'&&term.trim()&&term.length<=100?[term.trim()]:[]
 }))].slice(0,5)
 return meanings.length?json({kind:'found',meanings}):deny(503)
}

async function serve(req:Request,env:Environment){
 const url=new URL(req.url)
 if(url.origin!==env.ORIGIN||url.search)return deny(404)
 if(url.pathname==='/api/code')return code(req,env)
 const dictionary=url.pathname==='/api/dictionary'
 if(dictionary){
  if(req.method!=='POST')return deny(405)
  if(req.headers.get('origin')!==env.ORIGIN)return deny(403)
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??''))return deny(415)
 }else if(req.method!=='GET'&&req.method!=='HEAD')return deny(405)
 const file=url.pathname==='/'?'index.html':url.pathname.slice(1)
 if(publicFiles.has(file)){
  const res=await asset(env,file)
  if(res.status!==200)return deny(404)
  return req.method==='HEAD'?new Response(null,{headers:res.headers}):res
 }
 const audio=/^api\/audio\/([0-9a-f]{64})\/(0|[1-9][0-9]{0,5})$/.exec(file)
 if(!dictionary&&!audio&&file!=='api/access'&&!/^api\/pack\/[0-9a-f]{64}$/.test(file))return deny(404)
 const auth=req.headers.get('Authorization')
 if(!auth||auth.length>8192||!/^Bearer [A-Za-z0-9_.-]+$/.test(auth))return deny(401)
 const response=await post(env,'/rest/v1/rpc/dayling_access',{target:env.CHANNEL},auth)
 if(!response.ok)return deny([401,403].includes(response.status)?response.status:503)
 const data=await response.json() as {allowed?:boolean}
 if(data?.allowed===false)return deny(403)
 if(!permissionShape(data,env.CHANNEL))return deny(503)
 const release=data.release
 if(release&&env.CHANNEL==='beta'&&(release.scope!=='all'||!stableVersion(release.app)))return deny(403)
 if(release&&!env.RELEASES.some(r=>releaseShape(r)&&sameRelease(r,release)))return deny(503)
 if(file==='api/access')return json(release&&dictionaryEnabled(env,release)?{...data,dictionary:true}:data)
 if(dictionary){
  if(!release||req.headers.get('X-Dayling-Release')!==release.id)return deny(403)
  return lookup(req,env,release)
 }
 if(!release||(audio?audio[1]!==release.id:file!=='api/pack/'+release.id))return deny(403)
 if(audio){
  const index=Number(audio[2])
  const group=await asset(env,'restricted/'+release.id+'/'+Math.floor(index/tracksPerFile)+'.bin')
  if(group.status!==200)return deny(404)
  const clip=packTrack(await group.arrayBuffer(),index%tracksPerFile)
  if(!clip)return deny(404)
  return new Response(req.method==='HEAD'?null:clip,{headers:{'Content-Type':'audio/mpeg','Content-Length':String(clip.byteLength)}})
 }
 const pack=await asset(env,'restricted/'+release.id+'.zip')
 if(pack.status!==200)return deny(503)
 return new Response(req.method==='HEAD'?null:pack.body,{headers:{'Content-Type':'application/octet-stream'}})
}

export default {
 async fetch(req:Request,env:Environment){
  try{return protect(await serve(req,env),env.API)}
  catch{return protect(deny(503),env.API)}
 }
}
