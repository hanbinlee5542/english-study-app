import {it,expect,afterEach,vi} from 'vitest'
import worker from '../scripts/beta-worker'
import {feedbackText} from '../src/beta/feedback'
import type {Item} from '../src/domain/model'
import type {Release} from '../src/beta/release'
import {headerBytes,packTrack,tracksPerFile} from '../src/media/pack'
import {readFileSync} from 'node:fs'

const release:Release={id:'1'.repeat(64),scope:'intro',app:'0.1.0',content:'2026.1',commit:'2'.repeat(40)}
const origin='https://check.offline.invalid'
const workerEnv=()=>({
 ASSETS:{fetch:vi.fn(async(request:Request)=>new Response('fake '+new URL(request.url).pathname,{headers:{'Set-Cookie':'test=never'}}))},
 ORIGIN:origin,CHANNEL:'check' as const,API:'https://test.local.invalid',PUBLISHABLE:'test',RELEASES:[release]
})
const data={allowed:true,admin:false,user:crypto.randomUUID(),session:crypto.randomUUID(),now:Date.now(),release,channel:'check'}
afterEach(()=>vi.unstubAllGlobals())
const pack='/api/pack/'+release.id
const headers={Authorization:'Bearer fake-session'}
it('T04 V01 keeps each MP3 in the invited release and stops serving it after revocation',async()=>{
 const env=workerEnv()
 const api=vi.fn(async()=>Response.json(data))
 vi.stubGlobal('fetch',api)
 const clip=readFileSync('src/media/preview.mp3')
 const raw=new ArrayBuffer(headerBytes+clip.length)
 new Uint8Array(raw,headerBytes).set(clip)
 const view=new DataView(raw)
 for(let i=0;i<=tracksPerFile;i++)view.setUint32(4*i,i===0?headerBytes:raw.byteLength)
 env.ASSETS.fetch.mockImplementation(async req=>{
  expect(new URL(req.url).pathname).toBe('/restricted/'+release.id+'/1.bin')
  return new Response(raw)
 })
 const hit=(path:string,method='GET',auth=true)=>worker.fetch(new Request(origin+path,{method,headers:auth?headers:undefined}),env)
 const folder='/api/audio/'+release.id+'/'
 const file=folder+tracksPerFile
 for(const path of ['/restricted/'+release.id+'/1.bin',folder+'00',folder+'-1',file+'?q=1',folder+'9999999']){
  expect((await hit(path)).status).toBe(404)
 }
 expect((await hit(file,'GET',false)).status).toBe(401)
 expect(api).not.toHaveBeenCalled()
 expect((await hit('/api/audio/'+'2'.repeat(64)+'/32')).status).toBe(403)
 expect(env.ASSETS.fetch).not.toHaveBeenCalled()
 const audio=await hit(file)
 expect(audio.headers.get('Content-Type')).toBe('audio/mpeg')
 expect(audio.headers.get('Cache-Control')).toContain('no-store')
 expect(Buffer.from(await audio.arrayBuffer()).equals(clip)).toBe(true)
 expect(await (await hit(file,'HEAD')).text()).toBe('')
 expect((await hit(folder+(tracksPerFile+1))).status).toBe(404)
 api.mockImplementationOnce(async()=>Response.json({allowed:false}))
 expect((await hit(file)).status).toBe(403)
 expect(env.ASSETS.fetch).toHaveBeenCalledTimes(3)
 view.setUint32(4,headerBytes-1)
 expect(packTrack(raw,0)).toBeUndefined()
 expect(packTrack(raw.slice(0,12),0)).toBeUndefined()
})
it('T04 denies every entry point except the explicit public shell before authorization',async()=>{
 const env=workerEnv()
 const api=vi.fn()
 vi.stubGlobal('fetch',api)
 const start=await worker.fetch(new Request(origin+'/'),env)
 expect(start.status).toBe(200)
 expect(start.headers.get('Set-Cookie')).toBeNull()
 expect(start.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
 const paths=['/data/words.bin','/data/lessons.bin','/words.tsv','/admin','/private.js','/restricted/'+release.id+'.zip','/restricted%2F'+release.id+'.zip','/sw.js?file=private','/api/admin','/api/pack','/entry.js.map']
 for(const name of paths)expect((await worker.fetch(new Request(origin+name),env)).status,name).toBe(404)
 expect((await worker.fetch(new Request('https://preview.offline.invalid/'),env)).status).toBe(404)
 for(const method of ['GET','HEAD'])expect((await worker.fetch(new Request(origin+pack,{method}),env)).status).toBe(401)
 expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1)
 expect(api).not.toHaveBeenCalled()
})
it('T04 authorizes this channel and immutable release on every package request, including after revocation',async()=>{
 const env=workerEnv()
 const fetcher=vi.fn(async()=>Response.json(data))
 vi.stubGlobal('fetch',fetcher)
 const load=()=>worker.fetch(new Request(origin+pack,{headers}),env)
 for(const denied of [{allowed:false},{...data,channel:'beta'},{...data,release:null},{...data,release:{...release,scope:'all'}},{...data,admin:true}]){
  fetcher.mockImplementationOnce(async()=>Response.json(denied))
  expect((await load()).ok).toBe(false)
 }
 expect(env.ASSETS.fetch).not.toHaveBeenCalled()
 const result=await load()
 expect(result.ok).toBe(true)
 expect(result.headers.get('Cache-Control')).toContain('no-store')
 expect(await result.text()).toBe('fake /restricted/'+release.id+'.zip')
 fetcher.mockImplementationOnce(async()=>Response.json({allowed:false}))
 expect((await load()).status).toBe(403)
 expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1)
 expect(fetcher).toHaveBeenCalledTimes(7)
})
it('T03 forwards only same-origin code actions to a server-selected channel',async()=>{
 const env=workerEnv()
 const id=crypto.randomUUID()
 let sent:unknown
 vi.stubGlobal('fetch',vi.fn(async(url:string,init:RequestInit)=>{
  expect(url).toBe(env.API+'/functions/v1/dayling-code')
  expect(init.redirect).toBe('manual')
  sent=JSON.parse(String(init.body))
  return Response.json({challenge:id,extra:'discard'},{status:202})
 }))
 const post=(source:string,payload:unknown)=>worker.fetch(new Request(origin+'/api/code',{method:'POST',
  headers:{Origin:source,'Content-Type':'application/json'},body:JSON.stringify(payload)}),env)
 const payload={email:'test@example.invalid',channel:'beta',role:'admin',action:'request'}
 expect((await post('https://elsewhere.invalid',payload)).status).toBe(403)
 expect((await post(origin,{...payload,action:'admin'})).status).toBe(400)
 expect((await post(origin,{...payload,extra:'x'.repeat(3000)})).status).toBe(400)
 expect(sent).toBeUndefined()
 expect(await (await post(origin,payload)).json()).toEqual({challenge:id,retryAfter:60})
 expect(sent).toEqual({channel:'check',action:'request',email:payload.email})
})
it('T12 keeps all personal and private fields out of feedback, even for a custom item',()=>{
 const item:Item={id:'base-river',grade:1,level:1,topic:'메모',en:'secret',ko:'개인 답안'}
 expect(feedbackText(release,item,'listen')).toBe('Dayling 0.1.0 · 자료 2026.1\n등급 A1\n유형 듣고 뜻 고르기\n문항 base-river')
 expect(feedbackText(release,{...item,id:'user-custom'},'listen')).toBeUndefined()
 expect(feedbackText(release,{...item,grade:3},'listen')).toBeUndefined()
 expect(feedbackText(release,{...item,id:'base-river\nprivate'},'listen')).toBeUndefined()
})
it('T01 T11 an old trial or non-final version can never reach friends through a stale access reply',async()=>{
 const env={...workerEnv(),CHANNEL:'beta' as const}
 for(const r of [release,{...release,app:'v1.0.0'},{...release,scope:'all' as const,app:'0.1.0-beta.abcd.all'}]){
  env.RELEASES=[r]
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({...data,channel:'beta',release:r})))
  for(const route of ['/api/access',pack,'/api/audio/'+release.id+'/0']){
   expect((await worker.fetch(new Request(origin+route,{headers}),env)).status).toBe(403)
  }
  expect(env.ASSETS.fetch).not.toHaveBeenCalled()
 }
})
