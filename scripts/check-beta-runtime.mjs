// This checks the actual Cloudflare runtime and asset router. Both the
// identity provider and the broker are replaced with a loopback-only fixture.
import {candidate,hash,read} from './beta-candidate.mjs'
import {createServer} from 'node:http'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
process.env.WRANGLER_SEND_METRICS='false'
process.env.WRANGLER_HIDE_BANNER='true'
process.env.WRANGLER_LOG_PATH=resolve('.local/runtime-worker.log')
const {unstable_dev}=await import('wrangler')
const c=candidate()
const user=randomUUID(),session=randomUUID()
const records=[]
for(const channel of ['check','beta']){
 const config=c.path+'/'+channel+'.jsonc',opts=JSON.parse(read(config))
 const port=channel==='check'?4629:4630
 const ORIGIN='http://127.0.0.1:'+port
 let granted=false,enabled=false,accessCalls=0,redirectCount=0
 const challenge=randomUUID()
 const rpc=createServer(async(request,response)=>{
  response.setHeader('Content-Type','application/json')
  let res,status=200
  if(request.url==='/redirected'){redirectCount++;status=403}
  else if(request.method!=='POST'||request.headers.apikey!=='stub')status=403
  else{
   const chunks=[]
   for await(const chunk of request)chunks.push(chunk)
   const body=JSON.parse(Buffer.concat(chunks))
   if(request.url==='/rest/v1/rpc/dayling_access'&&body.target===channel&&request.headers.authorization==='Bearer fixture'){
    ++accessCalls
    res=granted?{allowed:true,user,session,admin:channel==='beta',now:Date.now(),channel,release:enabled?c.release:null}:{allowed:false}
   }else if(request.url==='/functions/v1/dayling-code'&&body.action==='request'&&body.channel===channel&&body.email==='fixture@example.invalid'){
    res={challenge,internal:'must not leave broker'}
    status=202
   }else if(request.url==='/functions/v1/dayling-code'&&body.action==='verify'&&body.channel===channel&&body.challenge===challenge&&body.email==='fixture@example.invalid'){
    res={session:{access_token:'local-access',refresh_token:'local-refresh',ignored:'discard'}}
   }else if(request.url==='/rest/v1/rpc/dayling_access'&&request.headers.authorization==='Bearer moving'){
    status=307
    response.setHeader('Location','/redirected')
   }else status=403
  }
  response.statusCode=status
  response.end(JSON.stringify(res??{ok:false}))
 })
 await new Promise((ok,fail)=>rpc.listen(0,'127.0.0.1',ok).once('error',fail))
 const API='http://127.0.0.1:'+rpc.address().port
 let worker
 try{
  worker=await unstable_dev('scripts/beta-worker.ts',{
   config,envFiles:[],ip:'127.0.0.1',port,local:true,persist:false,inspect:false,logLevel:'error',
   vars:{...opts.vars,ORIGIN,API,PUBLISHABLE:'stub'},
   experimental:{forceLocal:true,disableExperimentalWarning:true,liveReload:false,watch:false,disableDevRegistry:true,showInteractiveDevSession:false}
  })
  assert.equal(worker.address,'127.0.0.1')
  assert.equal(worker.port,port)
  const hit=(path,init)=>fetch(ORIGIN+path,{redirect:'error',signal:AbortSignal.timeout(12000),...init})
  const home=await hit('/')
  assert.equal(home.status,200)
  assert.ok(home.headers.get('content-security-policy')?.includes(API))
  assert.equal(hash(new Uint8Array(await home.arrayBuffer())),c.source.digests['index.html'])
  const path='/api/pack/'+c.release.id,raw='/restricted/'+c.release.id+'.zip'
  const request=(method='GET',uri=path)=>hit(uri,{method,headers:{Authorization:'Bearer fixture'}})
  assert.equal((await hit(raw)).status,404)
  assert.equal((await hit(path)).status,401)
  assert.equal((await request()).status,403)
  const redirected=await hit(path,{headers:{Authorization:'Bearer moving'}})
  assert.equal(redirected.status,503)
  assert.equal(redirectCount,0)
  granted=true
  assert.equal((await request()).status,403)
  enabled=true
  const access=await (await request('GET','/api/access')).json()
  assert.equal(access.channel,channel)
  assert.deepEqual(access.release,c.release)
  assert.equal((await request('GET',raw)).status,404)
  const archive=await request()
  assert.equal(archive.status,200)
  assert.match(archive.headers.get('cache-control'),/no-store/)
  const bytes=new Uint8Array(await archive.arrayBuffer())
  assert.equal(hash(bytes),c.release.id)
  const post=(origin,body={})=>hit('/api/code',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({action:'request',email:'fixture@example.invalid',...body})})
  assert.equal((await post('https://other.invalid')).status,403)
  const code=await post(ORIGIN)
  assert.equal(code.status,202)
  assert.deepEqual(await code.json(),{challenge,retryAfter:60})
  const receipt=await post(ORIGIN,{action:'verify',challenge,token:'local-fixture'})
  assert.equal(receipt.status,200)
  assert.deepEqual(await receipt.json(),{session:{access_token:'local-access',refresh_token:'local-refresh'}})
  granted=false
  assert.equal((await request()).status,403)
  assert.equal((await request('HEAD')).status,403)
  assert.equal(accessCalls,6)
  const result={candidate:c.localid,at:new Date().toISOString(),channel,local:true,mock:true,bytes:bytes.length,accessCalls,deniedAfterRevoke:true}
  records.push(result)
  console.log(JSON.stringify(result))
 }finally{
  if(worker)await worker.stop()
  rpc.closeAllConnections()
  rpc.close()
 }
}
writeFileSync(c.folder+'/wrangler-local.json',JSON.stringify(records,null,2))
console.log('Tests  '+records.length+' passed ('+records.length+')')
