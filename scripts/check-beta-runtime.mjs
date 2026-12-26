// This checks the actual Cloudflare runtime and asset router. Both the
// identity provider and the broker are replaced with a loopback-only fixture.
import {stableVersion} from '../src/beta/release.ts'
import {workerReleases} from './beta-previous.ts'
import {candidate,hash,read} from './beta-candidate.mjs'
import {createServer} from 'node:http'
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {strFromU8,unzipSync} from 'fflate'
import {tracksPerFile} from '../src/media/pack.ts'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
// No local trace recorder. Its SQLite store is unrelated to serving
// assets and can fail to open in Windows projects with long paths.
process.env.X_LOCAL_OBSERVABILITY='false'
process.env.WRANGLER_SEND_METRICS='false'
process.env.WRANGLER_HIDE_BANNER='true'
process.env.WRANGLER_LOG_PATH=resolve('.local/runtime-worker.log')
const {unstable_dev}=await import('wrangler')
// Exercise the local router before the final commit without ever issuing
// a candidate receipt or using real project credentials.
const rehearsal=process.argv.includes('--rehearse')
function rehearsalBuild(){
 const {path,localid}=JSON.parse(read('.local/rehearsal.json'))
 if(!/^[0-9a-f]{64}$/.test(localid)||path!=='.local/editions/'+localid)throw Error('시험 폴더를 확인해 주세요.')
 const source=JSON.parse(read(path+'/manifest.json'))
 if(source.localid!==localid||source.preview!==true)throw Error('모의 빌드가 필요해요.')
 const folder=path+'/rehearsal'
 mkdirSync(folder,{recursive:true})
 return {source,path,localid,folder,release:source.release}
}
const c=rehearsal?rehearsalBuild():candidate()
const prior=(c.source.previous??c.source.priorTrial)?.release
// Use the count actually delivered to the app, including short rehearsals.
const zip=readFileSync(c.path+'/assets/restricted/'+c.release.id+'.zip')
const metadata=unzipSync(zip,{filter:f=>f.name==='material.json'})['material.json']
const count=JSON.parse(strFromU8(metadata)).audio.count
assert.ok(Number.isSafeInteger(count)&&count>0)
function sample(index){
 const key='restricted/'+c.release.id+'/'+Math.floor(index/tracksPerFile)+'.bin'
 const group=readFileSync(c.path+'/assets/'+key)
 assert.equal(hash(group),c.source.digests[key])
 const offset=(index%tracksPerFile)*4
 const file=group.subarray(group.readUInt32BE(offset),group.readUInt32BE(offset+4))
 assert.ok(file.length>256&&file[0]===255)
 return file
}
const user=randomUUID(),session=randomUUID()
const records=[]
for(const channel of ['check','beta']){
 const config=c.path+'/'+(rehearsal?'local-':'')+channel+'.jsonc'
 if(rehearsal)writeFileSync(config,JSON.stringify({
  name:'local-'+channel,main:'../../../scripts/beta-worker.ts',compatibility_date:'2026-12-01',
  workers_dev:false,preview_urls:false,send_metrics:false,observability:{enabled:false},
  assets:{binding:'ASSETS',directory:'./assets',run_worker_first:true,html_handling:'none',not_found_handling:'none'},
  vars:{CHANNEL:channel,RELEASES:workerReleases(c.source,channel)}
 }))
 const opts=JSON.parse(read(config))
 const port=channel==='check'?4629:4630
 const ORIGIN='http://127.0.0.1:'+port
 let selected=c.release,granted=false,enabled=false,accessCalls=0,redirectCount=0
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
    res=granted?{allowed:true,user,session,admin:channel==='beta',now:Date.now(),channel,release:enabled?selected:null}:{allowed:false}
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
  const clip='/api/audio/'+c.release.id+'/0'
  assert.equal((await hit('/restricted/'+c.release.id+'/0.bin')).status,404)
  assert.equal((await hit(clip)).status,401)
  const spoken=await request('GET',clip)
  assert.equal(spoken.status,200)
  assert.equal(spoken.headers.get('content-type'),'audio/mpeg')
  assert.match(spoken.headers.get('cache-control'),/no-store/)
  const voice=new Uint8Array(await spoken.arrayBuffer())
  assert.equal(hash(voice),hash(sample(0)))
  const last='/api/audio/'+c.release.id+'/'+(count-1)
  const lastReply=await request('GET',last)
  assert.equal(lastReply.status,200)
  assert.equal(hash(new Uint8Array(await lastReply.arrayBuffer())),hash(sample(count-1)))
  assert.equal((await request('GET','/api/audio/'+c.release.id+'/'+count)).status,404)
  if(prior){
   // The same Worker must serve either release, never a mix of two.
   const oldZip='/api/pack/'+prior.id,oldClip='/api/audio/'+prior.id+'/0'
   const hasAudio=!!c.source.digests['restricted/'+prior.id+'/0.bin']
   assert.equal((await hit('/restricted/'+prior.id+'.zip')).status,404)
   assert.equal((await hit('/restricted/'+prior.id+'/0.bin')).status,404)
   assert.equal((await hit(oldZip)).status,401)
   assert.equal((await hit(oldClip)).status,401)
   assert.equal((await request('GET',oldZip)).status,403)
   assert.equal((await request('GET',oldClip)).status,403)
   selected=prior
   if(c.source.priorTrial&&channel==='beta'){
    // Older trials must never be granted to friends even on a stale reply.
    const denied=prior.scope==='intro'||!stableVersion(prior.app)?403:503
    for(const url of ['/api/access',path,clip,oldZip,oldClip]){
     assert.equal((await request('GET',url)).status,denied)
    }
   }else{
    assert.equal((await request()).status,403)
    assert.equal((await request('GET',clip)).status,403)
    const original=await request('GET',oldZip)
    assert.equal(original.status,200)
    assert.equal(hash(new Uint8Array(await original.arrayBuffer())),prior.id)
    const previousAudio=await request('GET',oldClip)
    assert.equal(previousAudio.status,hasAudio?200:404)
    if(hasAudio){
     assert.equal(previousAudio.headers.get('content-type'),'audio/mpeg')
     assert.match(previousAudio.headers.get('cache-control'),/no-store/)
     const sample=new Uint8Array(await previousAudio.arrayBuffer())
     assert.ok(sample.length>256&&sample[0]===255)
    }
   }
   selected=c.release
   assert.equal((await request('GET',oldClip)).status,403)
   const restored=await request('GET',clip)
   assert.equal(restored.status,200)
   assert.equal(hash(new Uint8Array(await restored.arrayBuffer())),hash(voice))
  }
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
  assert.equal((await request('GET',clip)).status,403)
  assert.equal(accessCalls,c.source.priorTrial&&channel==='beta'?19:prior?18:10)
  const result={candidate:c.localid,rehearsal,at:new Date().toISOString(),channel,local:true,mock:true,bytes:bytes.length,clips:count,accessCalls,deniedAfterRevoke:true,previous:prior?.id}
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
