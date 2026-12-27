import {candidate,hash} from './beta-candidate.mjs'
import {writeFileSync} from 'node:fs'

// No credentials, mailbox or challenge are sent by these checks.
const c=candidate()
const picked=process.argv.slice(2)
const sites=picked.length?picked:['check','beta']
if(sites.some(name=>!['check','beta'].includes(name)))throw Error('확인할 수 없는 주소')
// A failed or interrupted recheck must not reuse a previous passing receipt.
for(const site of sites)writeFileSync(c.folder+'/'+site+'-https.json',JSON.stringify({candidate:c.localid,passed:false}))
for(const site of sites){
 const origin='https://'+site+'.dayling-study.workers.dev'
 const hit=path=>fetch(origin+path,{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(15000)})
 const result={candidate:c.localid,site,at:new Date().toISOString(),public:0,denied:[],passed:false}
 for(const [file,expected] of Object.entries(c.source.digests)){
  if(file.startsWith('restricted/'))continue
  const response=await hit(file==='index.html'?'/':'/'+file)
  const digest=hash(new Uint8Array(await response.arrayBuffer()))
  if(response.status!==200||digest!==expected||!response.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"))
   throw Error(site+' 공개 파일 확인 실패 '+file+' '+response.status+' '+(expected===digest?'headers':'content'))
  result.public++
 }
 const fallback=c.source.previous??c.source.priorTrial
 const releases=fallback?[c.release,fallback.release]:[c.release]
 for(const path of ['/admin','/data/words.bin','/data/lessons.bin','/data/words.tsv','/study.js',
  '/material.json','/api/access',...releases.flatMap(({id})=>[
   '/restricted/'+id+'.zip','/api/pack/'+id,'/restricted/'+id+'/0.bin','/api/audio/'+id+'/0'
  ])]){
  const res=await hit(path)
  await res.body?.cancel()
  if(res.status!==(path.startsWith('/api/')?401:404))throw Error(site+' 접근 차단 확인 실패 '+res.status)
  result.denied.push(res.status)
 }
 // This never submits a dictionary term or a token. A disabled integration
 // must still require the same origin and invitation as an enabled one.
 for(const [source,expected] of [[origin,401],['https://dayling.invalid',403]]){
  const res=await fetch(origin+'/api/dictionary',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),
   headers:{Origin:source,'Content-Type':'application/json'},body:'{}'})
  await res.body?.cancel()
  if(res.status!==expected)throw Error(site+' 사전 접근 차단 확인 실패 '+res.status)
  result.denied.push(res.status)
 }
 result.passed=true
 const name=c.folder+'/'+site+'-https'
 const body=JSON.stringify(result,null,2)
 writeFileSync(name+'.txt',body)
 writeFileSync(name+'.json',JSON.stringify({candidate:c.localid,at:result.at,passed:true,hash:hash(body)},null,2))
 console.log(JSON.stringify(result))
}
