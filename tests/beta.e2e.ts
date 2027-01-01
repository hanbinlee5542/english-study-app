import {test,expect,type Page} from '@playwright/test'
import {setPhoneOffline} from './offline'
import {existsSync,readFileSync} from 'node:fs'
import {unzipSync} from 'fflate'
import {packTrack,tracksPerFile} from '../src/media/pack'
import {courseLines,mediaKey} from '../src/media/lines'
import type {StudyMaterial} from '../src/beta/material'
import {randomUUID} from 'node:crypto'
import {grades,initialProfile,emptyMeta} from '../src/domain/model'
import {begin} from '../src/domain/start'
import type {Release} from '../src/beta/release'

const pointer=process.env.DAYLING_CANDIDATE?'.local/candidate.json':'.local/rehearsal.json'
const {release,path}=JSON.parse(readFileSync(pointer,'utf8')) as {release:Release,path:string}
if(release.scope!=='all'||!/^v[1-9]\d*\.\d+\.\d+$/.test(release.app))throw Error('Expected one formal release for all seven grades')
const {priorTrial,previous}=JSON.parse(readFileSync(path+'/manifest.json','utf8')) as {priorTrial?:{release:Release},previous?:{release:Release}}
const earlier=priorTrial??previous
const audioPack=(index:number,id=release.id)=>path+'/assets/restricted/'+id+'/'+Math.floor(index/tracksPerFile)+'.bin'
const switchPath=()=>'.local/switch-fixture/'+path.split('/').at(-1)
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const person={id:randomUUID(),email:'participant@example.invalid',app_metadata:{provider:'email'},user_metadata:{},aud:'authenticated'}
const b64=(value:object)=>Buffer.from(JSON.stringify(value)).toString('base64url')
function token(user:string,sid:string){
 return [b64({alg:'test',typ:'JWT'}),b64({session_id:sid,sub:user,exp:Math.floor(Date.now()/1000)+3600}),b64({local:true})].join('.')
}
type InviteLog={ops:string[],attempts:string[],mode?:'failed'|'lost',inviteReserved?:number,reserved?:number,wait?:boolean,maxFriends?:number}
type State={allowed:boolean,admin:boolean,invites?:InviteLog,opened:boolean,paused?:boolean,limit:boolean,offline:boolean,packs:number,syncs:number,requests:number,revision:number,documents:Record<string,unknown>,corrupt:boolean,upgrade?:Release,clips?:number,track?:number,staleClips?:number,dictionary?:unknown[]}
const state=():State=>({allowed:true,admin:false,opened:true,limit:false,offline:false,packs:0,syncs:0,requests:0,revision:0,documents:{},corrupt:false})
const contextError=(page:Page)=>page.on('pageerror',error=>console.error('Page error',error.message.slice(0,180)))
// WebKit may let its service worker handle a fetch before Playwright's
// route interceptor. Intercept the two transports in the test document
// instead, leaving the real installation, offline cache and app code intact.
type Reply={status?:number,body?:string|Buffer,contentType?:string,path?:string,json?:unknown,headers?:Record<string,string>}
type Wire={request:()=>{url:()=>string,headers:()=>Record<string,string>,postDataJSON:()=>Record<string,string>},
 fulfill:(res:Reply)=>Promise<void>,abort:()=>Promise<void>}
async function transport(page:Page,name:'entry'|'database',serve:(route:Wire)=>Promise<void>){
 if(page.context().browser()?.browserType().name()!=='webkit'){
  await page.route(name==='entry'?'**/api/**':/^https:\/\//,route=>serve(route))
  return
 }
 await page.exposeFunction('__wire'+name,async(url:string,headers:Record<string,string>,body:string)=>{
  let result:Reply|undefined
  await serve({
   request:()=>({url:()=>url,headers:()=>headers,postDataJSON:()=>JSON.parse(body)}),
   fulfill:async res=>{result=res},
   abort:async()=>{result=undefined}
  })
  if(Buffer.isBuffer(result?.body))return {bytes:result.body.toString('base64'),contentType:result.contentType}
  if(result?.path)return {bytes:readFileSync(result.path).toString('base64'),contentType:result.contentType}
  return result
 })
}
async function webkitTransport(page:Page){
 if(page.context().browser()?.browserType().name()!=='webkit')return
 await page.addInitScript(()=>{
  type Mock=(url:string,headers:Record<string,string>,body:string)=>Promise<(Omit<Reply,'body'>&{body?:string,bytes?:string})|undefined>
  const bindings=window as unknown as {__wireentry:Mock,__wiredatabase:Mock}
  const builtin=window.fetch.bind(window)
  window.fetch=async(input,init)=>{
   const req=new Request(input,init)
   const url=new URL(req.url)
   const mock=url.protocol==='https:'?bindings.__wiredatabase:url.pathname.startsWith('/api/')?bindings.__wireentry:undefined
   if(!mock)return builtin(req)
   const response=await mock(req.url,Object.fromEntries(req.headers),await req.text())
   if(!response)throw TypeError('test link offline')
   const body=response.bytes?Uint8Array.from(atob(response.bytes),c=>c.charCodeAt(0)):response.body??JSON.stringify(response.json)
   return new Response(body,{status:response.status??200,headers:{'Content-Type':response.contentType??'application/json'}})
  }
 })
}
async function install(page:Page,s=state(),account=person){
 contextError(page)
 const sid=randomUUID()
 const session={access_token:token(account.id,sid),refresh_token:'fake-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user:account}
 const members:{address:string,version:number,status:string,registered:string,invited:string,revoked?:string,mail?:string,mailAt?:string}[]=[]
 await transport(page,'entry',async route=>{
  if(s.offline)return route.abort()
  const url=new URL(route.request().url())
  const ok=(json:unknown,status=200)=>route.fulfill({json,status,headers:{'Cache-Control':'no-store'}})
  if(url.pathname==='/api/code'){
   const body=route.request().postDataJSON()
   s.requests++
   if(s.limit)return ok({},429)
   if(body.action==='request')return ok({challenge:randomUUID()},202)
   if(body.email!==account.email||body.token!=='123456'||!s.allowed)return ok({},400)
   return ok({session})
  }
  if(!s.allowed||!route.request().headers().authorization)return ok({allowed:false},403)
  if(url.pathname==='/api/access')return ok({allowed:true,release:s.opened?s.upgrade??release:null,admin:s.admin,channel:url.hostname==='localhost'?'check':'beta',user:account.id,session:sid,now:Date.now(),dictionary:!!s.dictionary})
  const selected=s.upgrade??release
  if(url.pathname==='/api/dictionary'&&s.dictionary){
   if(route.request().headers()['x-dayling-release']!==selected.id)return ok({},403)
   s.dictionary.push(route.request().postDataJSON())
   return ok({kind:'found',meanings:['원자']})
  }
  const prefix='/api/audio/'+selected.id+'/'
  if(url.pathname.startsWith('/api/audio/')&&!url.pathname.startsWith(prefix)){
   s.staleClips=(s.staleClips??0)+1
   return ok({},403)
  }
  if(s.opened&&url.pathname.startsWith(prefix)){
   const ordinal=url.pathname.slice(prefix.length)
   if(!/^(0|[1-9]\d{0,5})$/.test(ordinal))return ok({},404)
   const index=Number(ordinal)
   const file=audioPack(index,selected.id)
   if(!existsSync(file))return ok({},404)
   const clip=packTrack(Uint8Array.from(readFileSync(file)).buffer,index%tracksPerFile)
   if(!clip)return ok({},404)
   s.clips=(s.clips??0)+1
   s.track=index
   return route.fulfill({body:Buffer.from(clip),contentType:'audio/mpeg'})
  }
  if(s.opened&&url.pathname==='/api/pack/'+(s.upgrade??release).id){
   s.packs++
   if(s.corrupt)return route.fulfill({body:'partial'})
   const packed=selected.id===release.id||selected.id===earlier?.release.id
   return route.fulfill({path:packed?path+'/assets/restricted/'+selected.id+'.zip':switchPath()+'/test.zip',contentType:'application/octet-stream'})
  }
  return ok({},404)
 })
 // No real account or network request ever participates in this suite.
 await transport(page,'database',async route=>{
  if(s.offline)return route.abort()
  const url=new URL(route.request().url())
  const reply=(json:unknown,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':'*'}})
  if(url.pathname.endsWith('/user'))return reply(account)
  if(url.pathname.endsWith('/token'))return reply(session)
  if(url.pathname.endsWith('/logout'))return reply({})
  if(url.pathname==='/functions/v1/dayling-invite'){
   const {op,inbox,expected_generation:generation,request_id:id}=route.request().postDataJSON()
   const log=s.invites
   log?.ops.push(op)
   if(!s.admin||!s.allowed||!s.opened||route.request().headers().authorization!=='Bearer '+session.access_token)return reply({},403)
   expect(id).toMatch(/^[a-f0-9-]{36}$/)
   if(log)expect(log.attempts).not.toContain(id)
   log?.attempts.push(id)
   let member=members.find(m=>m.address===inbox)
   const now=new Date().toISOString()
   if(op==='enroll'){
    expect(generation).toBeNull()
    if(member)return reply({error:'duplicate'})
    member={address:inbox,status:'waiting',version:1,registered:now,invited:now}
    members.push(member)
   }else{
    if(!member||member.version!==Number(generation))return reply({error:'stale'})
    if(op==='restore'&&member.revoked){
     member.revoked=undefined;member.version++;member.status='waiting';member.invited=now
    }else if(op!=='resend'||member.revoked)return reply({error:'invalid'})
   }
   member.mailAt=now
   member.mail=log?.mode==='failed'?'failed':'accepted'
   if(log?.mode==='lost')return route.abort()
   return reply({status:member.mail})
  }
  if(url.pathname.endsWith('/dayling_invites'))s.invites?.ops.push(route.request().postDataJSON().op==='list'?'list':'edit')
  if(url.pathname.endsWith('/dayling_invites')&&s.admin&&s.allowed){
   const {op,inbox}=route.request().postDataJSON()
   const member=members.find(m=>m.address===inbox)
   if(op==='enroll'){
    if(member)return reply({error:'duplicate'})
    const registered=new Date().toISOString()
    members.push({address:inbox,status:s.opened?'waiting':'closed',version:1,registered,invited:registered})
   }else if(op==='revoke'&&member){member.status='revoked';member.version++;member.revoked=new Date().toISOString()}
   else if(op==='restore'&&member){member.status=s.opened?'waiting':'closed';member.version++;member.revoked=undefined}
   return reply({release:s.opened?release:null,checked:new Date().toISOString(),
    members:members.map(m=>({...m,retryAt:s.invites?.wait?new Date(Date.now()+60000).toISOString():undefined})),
    events:[],offlineHours:168,maxFriends:s.invites?.maxFriends??10,mailLimit:120,reserved:s.invites?.reserved??0,failed:0,
    inviteReserved:s.invites?.inviteReserved??0,inviteLimit:20,
    report:{grades:grades.map(name=>({name,total:5,complete:5,changed:0})),blocks:s.opened?[]:['기기 확인'],
     paused:s.paused?{security:false}:undefined,
     upcoming:s.opened||s.paused?{title:'학습 장애 긴급 수정',candidate:'next-test',
      grades:[{name:'A2',total:6,complete:5,changed:1}],blocks:['설치판 확인']}:undefined}})
  }
  if(/\/dayling_exchange(?:_page)?$/.test(url.pathname)){
   s.syncs++
   if(!s.allowed||s.limit)return reply({},s.limit?429:403)
   const {expected,expected_owner,patch}=route.request().postDataJSON()
   expect(expected_owner).toBe(account.id)
   if(Number(expected)!==s.revision)return reply({revision:s.revision,accepted:false,documents:s.documents,next_key:null})
   if(Object.keys(patch).length){Object.assign(s.documents,patch);s.revision++}
   return reply({revision:s.revision,accepted:true,documents:{}})
  }
  return route.abort()
 })
 await webkitTransport(page)
 return s
}
async function requestCode(page:Page,email=person.email,start='/'){
 await page.goto(start)
 await page.getByLabel('이메일',{exact:true}).fill(email)
 await button(page,'인증번호 받기').click()
}
async function code(page:Page,value='123456'){
 await page.getByLabel('인증번호',{exact:true}).fill(value)
 await button(page,'인증하고 시작하기').click()
}
async function enter(page:Page,email=person.email){
 await requestCode(page,email)
 await code(page)
 // First sign-in downloads, validates and persists the entire edition before
 // the settings button can appear. Keep ordinary interactions on the short wait.
 await expect(button(page,'설정')).toBeVisible({timeout:25000})
}
test('T01 T06 the check account can identify the active build even if the version number is unchanged',async({page,baseURL})=>{
 // On loopback, localhost selects the same role as the check address.
 const site=new URL(baseURL!)
 site.hostname='localhost'
 const s=await install(page)
 await requestCode(page,person.email,site.href)
 await expect(page.getByText('기기 시험용',{exact:true})).toBeVisible()
 await code(page)
 await expect(button(page,'설정')).toBeVisible({timeout:25000})
 await button(page,'설정').click()
 const account=page.locator('#account')
 await expect(account).toContainText('Dayling 시험용 · '+release.app+' ('+release.id.slice(0,8)+')')
 await expect(account).not.toContainText(release.id)
 await expect(button(page,'초대 관리')).toHaveCount(0)
 await page.reload()
 await expect(account).toContainText('('+release.id.slice(0,8)+')',{timeout:25000})
 expect(s.requests).toBe(2)
})
test('V01 T04 media preview decodes MP3 or reports the Windows WebKit media limitation',async({page},info)=>{
 const s=await install(page)
 await page.addInitScript(()=>{
  Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true})
  const play=HTMLMediaElement.prototype.play
  const seen=new WeakSet<HTMLMediaElement>()
  HTMLMediaElement.prototype.play=function(){
   if(!seen.has(this)){
    seen.add(this)
    this.addEventListener('ended',()=>{
     if(this.currentTime<0.1)return
     const log=document.body.dataset
     log.mediaEnds=String(Number(log.mediaEnds??0)+1)
     log.spokenSeconds=String(this.currentTime)
     log.spokenRate=String(this.playbackRate)
    })
   }
   return play.call(this)
  }
 })
 await enter(page)
 expect(s.clips??0).toBe(0)
 await button(page,'설정').click()
 const voice=page.getByRole('combobox',{name:'미국식 영어 음성'})
 if(info.project.name==='safari-engine')await expect(voice).toHaveValue('dayling:course-media')
 else await voice.selectOption('dayling:course-media')
 await expect(page.getByText(/AI로 합성한 음성/)).toBeVisible()
 await expect(page.getByText(/영어 단어는 K3로, 미리 듣기는 문장 음성/)).toBeVisible()
 const listen=button(page,'미리 듣기')
 await listen.click()
 if(process.platform==='win32'&&info.project.name==='safari-engine'&&await page.evaluate(()=>typeof AudioContext==='undefined')){
  // WinCairo cannot play object URLs. No native engine was supplied here,
  // so it must report failure and permit another explicit attempt.
  await expect(page.getByRole('alert')).toContainText('음성을 재생할 수 없어요')
  await expect(listen).toBeEnabled()
  expect(s.clips).toBe(1)
  await expect(page.locator('body')).not.toHaveAttribute('data-media-ends','1')
  return
 }
 await expect(page.locator('body')).toHaveAttribute('data-media-ends','1')
 expect(Number(await page.locator('body').getAttribute('data-spoken-seconds'))).toBeGreaterThan(.7)
 await page.getByRole('slider',{name:/재생 속도/}).press('ArrowLeft')
 await listen.click()
 await expect(page.locator('body')).toHaveAttribute('data-media-ends','2')
 expect(Number(await page.locator('body').getAttribute('data-spoken-rate'))).toBeCloseTo(.9)
 expect(s.clips).toBe(1)
 await expect(page.getByRole('alert')).toHaveCount(0)
})
async function applePlayer(page:Page){
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'userAgent',{value:'iPhone',configurable:true})
  Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true})
  const context={type:'auto'}
  Object.defineProperty(navigator,'audioSession',{value:context,configurable:true})
  const body=()=>document.body.dataset
  const log=(seconds:number,energy:number)=>{
   body().decoded=String(seconds)
   body().energy=String(energy)
   body().mediaRole=context.type
  }
  if(typeof AudioContext==='undefined'){
   // The Windows WebKit port lacks Web Audio. Exercise event ordering and
   // the PCM fallback boundary only. Chromium below decodes real bytes.
   class Context extends EventTarget{
    currentTime=0
    state='running'
    destination={}
    async decodeAudioData(data:ArrayBuffer){
     if(new Uint8Array(data)[0]!==255)throw Error('Missing MP3')
     log(1,0)
     return {duration:1}
    }
    createBufferSource(){
     const source={connect(){},disconnect(){},stop(){},onended:(()=>{}) as null|(()=>void),
      start:()=>setTimeout(()=>{this.currentTime=1;source.onended?.()},40)}
     return source
    }
    async close(){this.state='closed';body().closed='yes'}
   }
   Object.defineProperty(window,'AudioContext',{value:Context})
  }else{
   const decode=AudioContext.prototype.decodeAudioData
   const close=AudioContext.prototype.close
   AudioContext.prototype.decodeAudioData=async function(bytes:ArrayBuffer){
    const data=await decode.call(this,bytes)
    log(data.duration,data.getChannelData(0).reduce((peak,x)=>Math.max(peak,Math.abs(x)),0))
    return data
   }
   AudioContext.prototype.close=function(){body().closed='yes';return close.call(this)}
  }
 })
}
test('V01 T04 a playback context decodes the course clip, measures real output and releases the speaker',async({page,browserName})=>{
 const s=await install(page)
 await applePlayer(page)
 await enter(page)
 await button(page,'설정').click()
 await button(page,'미리 듣기').click()
 await expect(page.locator('body')).toHaveAttribute('data-media-role','playback')
 await expect(page.locator('body')).toHaveAttribute('data-closed','yes')
 expect(s.clips).toBe(1)
 const state=await page.evaluate(()=>({
  measured:Number(document.body.dataset.decoded),peak:Number(document.body.dataset.energy),
  type:(navigator as Navigator&{audioSession:{type:string}}).audioSession.type
 }))
 expect(state.measured).toBeGreaterThan(.7)
 if(browserName==='chromium')expect(state.peak).toBeGreaterThan(.1)
 expect(state.type).toBe('auto')
 expect(s.track).toBe(0)
 await expect(page.getByRole('alert')).toHaveCount(0)
 // A lightweight local rehearsal contains one group. Every full build,
 // including the actual candidate, must play the home sentence as well.
 if(!process.env.DAYLING_CANDIDATE&&!existsSync(audioPack(tracksPerFile)))return
 const zip=unzipSync(readFileSync(path+'/assets/restricted/'+release.id+'.zip'),{filter:f=>f.name==='material.json'})
 const material=JSON.parse(new TextDecoder().decode(zip['material.json'])) as StudyMaterial
 const lines=courseLines(material,material.audio?.uses)
 expect(material.audio?.count).toBe(lines.size)
 await page.getByRole('link',{name:'홈',exact:true}).click()
 const row=page.locator('.expression .english-line')
 const sentence=await row.locator('[lang="en"]').innerText()
 const index=lines.get(mediaKey(sentence))
 expect(index).toBeGreaterThan(0)
 for(let n=0;n<2;n++){
  await page.evaluate(()=>{for(const key of ['decoded','closed','energy','mediaRole'])delete document.body.dataset[key]})
  await row.getByRole('button',{name:'발음 듣기'}).click()
  await expect(page.locator('body')).toHaveAttribute('data-media-role','playback')
  await expect(page.locator('body')).toHaveAttribute('data-closed','yes')
  expect(s.track).toBe(index)
  expect(s.clips).toBe(2)
  const observed=await page.evaluate(()=>({
   seconds:Number(document.body.dataset.decoded),peak:Number(document.body.dataset.energy),
   type:(navigator as Navigator&{audioSession:{type:string}}).audioSession.type
  }))
  expect(observed.seconds).toBeGreaterThan(.4)
  if(browserName==='chromium')expect(observed.peak).toBeGreaterThan(.08)
  expect(observed.type).toBe('auto')
 }
 await expect(page.getByRole('alert')).toHaveCount(0)
})
test('V06 T06 installed Apple Ready reuses the protected clip and releases output before each mic session',{tag:'@phone-only'},async({page,browserName})=>{
 // A development rehearsal may contain only the first 32 audio clips.
 test.skip(!process.env.DAYLING_CANDIDATE&&!existsSync(audioPack(tracksPerFile)),'Requires the full media pack')
 const zip=unzipSync(readFileSync(path+'/assets/restricted/'+release.id+'.zip'),{filter:f=>f.name==='material.json'})
 const material=JSON.parse(new TextDecoder().decode(zip['material.json'])) as StudyMaterial
 const readyWord=courseLines(material,material.audio?.uses).get(mediaKey('ready'))
 expect(readyWord).toBeGreaterThan(0)
 const s=await install(page)
 await applePlayer(page)
 await page.addInitScript(()=>{
  const query=window.matchMedia.bind(window)
  window.matchMedia=text=>query(text==='(display-mode: standalone)'?'(min-width: 1px)':text)
  let count=0
  class NativeSpeech {
   onstart:(()=>void)|null=null
   onerror?:(e:{error:string})=>void
   onresult?:(e:{results:{transcript:string}[][]})=>void
   onend?:()=>void
   start(){
    const log=document.body.dataset
    log.starts=String(++count)
    this.onstart?.()
    if(count===1){this.onerror?.({error:'aborted'});return}
    log.recording=[log.closed,(navigator as Navigator&{audioSession:{type:string}}).audioSession.type].join('/')
    this.onresult?.({results:[[{transcript:count===2?'Hello':'Good morning'}]]})
    this.onend?.()
   }
   abort(){}
   stop(){this.onend?.()}
  }
  Object.defineProperty(window,'SpeechRecognition',{value:NativeSpeech,configurable:true})
 })
 await enter(page)
 await button(page,'말하기').click()
 await button(page,'말하기 시작').click()
 await button(page,'동의하고 말하기').click()
 await expect(page.locator('.speech p')).toContainText('음성 인식을 중단했어요')
 const retry=button(page,'‘Ready’ 안내 후 다시 말하기')
 for(const [n,text] of ['Hello','Good morning'].entries()){
  await page.evaluate(()=>{delete document.body.dataset.closed;delete document.body.dataset.recording})
  await retry.click()
  await expect(page.locator('.speech p')).toHaveText(text)
  await expect(page.locator('body')).toHaveAttribute('data-recording','yes/auto')
  await expect(page.locator('body')).toHaveAttribute('data-media-role','playback')
  await expect(page.locator('body')).toHaveAttribute('data-starts',String(n+2))
  expect(s.track).toBe(readyWord)
  expect(s.clips).toBe(1)
  if(browserName==='chromium')expect(await page.evaluate(()=>Number(document.body.dataset.energy))).toBeGreaterThan(.05)
 }
 expect(Object.keys(s.documents).filter(k=>k.startsWith('attempts/'))).toHaveLength(0)
})
test('T03 T04 guest installation, generic email, wrong code, limit and closed entry',async({page},info)=>{
 const s=await install(page)
 await page.goto('/#manage')
 await expect(page.getByRole('heading',{level:1})).toContainText('초대받은')
 await expect(page.getByText('오늘의 추천')).toHaveCount(0)
 await expect(page.getByText('초대 관리')).toHaveCount(0)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.screenshot({path:'.local/entry-'+info.project.name+'.png',fullPage:true})
 await page.getByLabel('이메일',{exact:true}).fill('unknown@example.invalid')
 await button(page,'인증번호 받기').click()
 await expect(page.getByText(/등록된 주소라면/)).toBeVisible()
 await code(page,'456789')
 await expect(page.getByRole('alert')).toContainText('만료')
 await button(page,'주소 변경').click()
 s.limit=true
 await button(page,'인증번호 받기').click()
 await expect(page.getByRole('alert')).toContainText('한도')
 expect(s.packs).toBe(0)
 expect(s.syncs).toBe(0)
})
test('T02 prelaunch operator enrolls, searches, revokes and explicitly restores without a study grant',async({page},info)=>{
 const s=await install(page)
 s.admin=true
 s.opened=false
 await requestCode(page)
 await code(page)
 await expect(page.getByRole('heading',{name:'운영자 화면',level:1})).toBeVisible()
 await expect(page.getByRole('heading',{name:'초대 관리',level:2})).toBeVisible()
 const inbox=page.getByLabel('초대할 이메일')
 await inbox.fill('Friend@Example.invalid')
 await button(page,'등록').click()
 await expect(page.getByText('friend@example.invalid')).toBeVisible()
 await expect(button(page,'초대 안내 복사')).toBeDisabled()
 await inbox.fill('friend@example.invalid')
 await button(page,'등록').click()
 await expect(page.getByRole('status')).toContainText('이미 등록')
 await page.getByLabel('초대 이메일 검색').fill('none')
 await expect(page.getByText('friend@example.invalid')).toHaveCount(0)
 await page.getByLabel('초대 이메일 검색').clear()
 await button(page,'초대 회수').click()
 await expect(page.getByText(/최대 168시간/)).toBeVisible()
 await button(page,'회수 확정').click()
 await button(page,'재초대').click()
 await expect(button(page,'초대 회수')).toBeEnabled()
 await page.screenshot({path:'.local/admin-'+info.project.name+'.png',fullPage:true})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 expect(s.packs).toBe(0)
 expect(s.syncs).toBe(0)
})
test('T02 T10 operator sees the live and staged versions separately without changing the invitation',async({page},info)=>{
 const s=await install(page)
 s.admin=true
 await enter(page)
 await button(page,'설정').click()
 await button(page,'초대 관리').click()
 const live=page.locator('section').filter({has:page.getByRole('heading',{name:'배포 현황'})})
 const pending=page.getByRole('region',{name:'다음 배포'})
 await expect(live).toContainText(release.app)
 await expect(live.locator('tbody tr')).toHaveCount(7)
 await expect(live).toContainText('Pre-A1 ~ C2')
 await expect(live).toContainText('5 / 5 · 100.00%')
 await expect(live).not.toContainText('설치판 확인')
 await expect(pending).toContainText('학습 장애 긴급 수정 · next-test')
 await expect(pending).toContainText('5 / 6 · 83.33%')
 await expect(pending).toContainText('설치판 확인')
 await page.getByLabel('초대할 이메일').fill('person@example.invalid')
 await button(page,'등록 및 초대 메일 발송').click()
 await expect(page.getByRole('status')).toContainText('발송이 접수됐어요')
 await expect(button(page,'초대 안내 복사')).toBeEnabled()
 await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:undefined})})
 await button(page,'초대 안내 복사').click()
 const message=await page.getByLabel('지인에게 공유할 안내').inputValue()
 expect(message).toContain('입문부터 고급까지')
 expect(message).toContain('진단')
 expect(message).not.toMatch(/베타|A2까지|준비 중/)
 expect(message).not.toMatch(/@|next-test/)
 await page.screenshot({path:'.local/transition-'+info.project.name+'.png',fullPage:true})
 s.paused=true
 s.opened=false
 await button(page,'새로고침').click()
 await expect(live).toContainText('일시 중지')
 await expect(pending).toContainText('수정본을 시험하고 있어요')
 await expect(pending).not.toContainText('계속 학습할 수 있어요')
 await expect(page.getByLabel('지인에게 공유할 안내')).toHaveCount(0)
 await expect(page.getByText('학습 화면 열기')).toHaveCount(0)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})
test('T02 operator registers once, retries just the failed mail, restores an invite and returns to saved study',async({page},info)=>{
 test.setTimeout(105000)
 await page.setViewportSize({width:320,height:690})
 const log:InviteLog={ops:[],attempts:[],mode:'failed',wait:true}
 const s=await install(page,{...state(),admin:true,invites:log})
 await enter(page)
 await button(page,'학습 시작하기').click()
 await page.locator('.choices button').first().click()
 await button(page,'확인').click()
 await button(page,'다음').click()
 await button(page,'학습 나가기').click()
 await button(page,'저장하고 나가기').click()
 await expect(button(page,'이어서 학습하기')).toBeVisible()
 await button(page,'설정').click()
 await button(page,'초대 관리').click()
 const email=page.getByLabel('초대할 이메일')
 const send=button(page,'등록 및 초대 메일 발송')
 const roster=page.getByRole('region',{name:'지인 목록'})
 const status=page.getByRole('status')
 await email.fill('Friend@Example.invalid')
 // Two submissions in the same event loop must not produce two requests.
 await send.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click()})
 await expect(status).toContainText('메일 발송에 실패했어요')
 await expect(email).toHaveValue('')
 await expect(roster.getByText('friend@example.invalid')).toHaveCount(1)
 await expect(roster).toContainText('첫 로그인 대기')
 await expect(roster).toContainText('메일 발송 실패')
 await expect(roster.getByRole('button',{name:/이후 가능/})).toBeDisabled()
 expect(log.ops).toEqual(['list','enroll','list'])
 await page.screenshot({path:'.local/invitation-retry-'+info.project.name+'.png',fullPage:true})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)

 log.mode=undefined;log.wait=false
 await button(page,'새로고침').click()
 await button(page,'메일 재발송').click()
 await expect(status).toContainText('발송이 접수됐어요')
 await expect(roster).toContainText('메일 발송 접수')
 await expect(roster.getByText('friend@example.invalid')).toHaveCount(1)
 expect(log.ops.filter(op=>op!=='list')).toEqual(['enroll','resend'])
 await email.fill('friend@example.invalid')
 await send.click()
 await expect(status).toContainText('이미 등록')
 await expect(roster.getByText('friend@example.invalid')).toHaveCount(1)
 await button(page,'초대 회수').click()
 await button(page,'회수 확정').click()
 await button(page,'재초대 및 메일 발송').click()
 await expect(status).toContainText('이용 권한을 복원했어요')
 await expect(roster).toContainText('첫 로그인 대기')
 await expect(roster).toContainText('메일 발송 접수')
 expect(log.ops.filter(op=>op!=='list')).toEqual(['enroll','resend','enroll','edit','restore'])
 await page.getByRole('link',{name:'학습 화면 열기'}).click()
 await expect(button(page,'이어서 학습하기')).toBeVisible({timeout:25000})
 await expect.poll(()=>Object.keys(s.documents).filter(k=>k.startsWith('attempts/')).length).toBe(1)
 expect(s.requests).toBe(2)
})
test('T02 operator reconciles a lost reply without resending and keeps revocation available at capacity',async({page})=>{
 const log:InviteLog={ops:[],attempts:[],mode:'lost',maxFriends:1}
 await install(page,{...state(),admin:true,invites:log})
 await enter(page)
 await button(page,'설정').click()
 await button(page,'초대 관리').click()
 const email=page.getByLabel('초대할 이메일')
 const send=button(page,'등록 및 초대 메일 발송')
 const refresh=button(page,'새로고침')
 await email.fill('only@example.invalid')
 await send.click()
 await expect(page.getByRole('status')).toContainText('발송 결과를 확인하지 못했어요')
 await expect(page.getByRole('region',{name:'지인 목록'})).toContainText('메일 발송 접수')
 await expect(send).toBeDisabled()
 await expect(button(page,'메일 재발송')).toBeEnabled()
 log.inviteReserved=20;log.maxFriends=10
 await refresh.click()
 await expect(page.getByText('20 / 20건')).toBeVisible()
 await expect(send).toBeDisabled()
 await expect(button(page,'메일 재발송')).toBeDisabled()
 log.reserved=119;log.inviteReserved=1
 await refresh.click()
 await expect(page.getByText(/로그인용 메일 1건/)).toBeVisible()
 await expect(send).toBeDisabled()
 await expect(button(page,'메일 재발송')).toBeDisabled()
 await expect(button(page,'초대 회수')).toBeEnabled()
 expect(log.ops.filter(op=>op!=='list')).toEqual(['enroll'])
})
test('T02 a learner opening the admin URL sees study without loading any invitation data',async({page})=>{
 const log:InviteLog={ops:[],attempts:[]}
 await install(page,{...state(),invites:log})
 await enter(page)
 await page.evaluate(()=>history.replaceState(null,'','/#manage'))
 await page.reload()
 await expect(button(page,'설정')).toBeVisible({timeout:25000})
 await button(page,'설정').click()
 await expect(button(page,'초대 관리')).toHaveCount(0)
 await expect(page.getByLabel('초대할 이메일')).toHaveCount(0)
 expect(log.ops).toEqual([])
})
test('T05 P02 the signed-in trial hides spelling clues until a hint is chosen',async({page,baseURL})=>{
 const site=new URL(baseURL!)
 site.hostname='localhost'
 const s=await install(page)
 await requestCode(page,person.email,site.href)
 await code(page)
 await expect(button(page,'설정')).toBeVisible({timeout:25000})
 await page.getByRole('link',{name:'학습',exact:true}).click()
 await page.getByLabel('어휘 수준').selectOption('0')
 await page.getByLabel('주제 직접 입력').fill('jump')
 for(const name of ['객관식','영어 → 한국어'])await button(page,name).click()
 await button(page,'정확히 일치 · 1개').click()
 // The search count is one spelling. Both senses now belong to Pre-A1.
 await button(page,'2문제 시작하기').click()
 const remaining=new Set(['뛰어오르다','점프'])
 for(let n=0;n<2;n++){
  const before=n?(s.clips??0):0
  if(n)await button(page,'다음').click()
  const prompt=page.locator('.prompt')
  await expect(prompt).toHaveText(/^(뛰어오르다|점프)$/)
  expect(remaining.delete((await prompt.innerText()).trim())).toBe(true)
  const exercise=page.locator('.exercise')
  await expect(exercise).not.toContainText(/jump|leap|취미|동사|명사|글자|j…/i)
  await button(page,'힌트 보기').click()
  await expect(exercise.locator('.hint-box p')).toHaveCount(0)
  await button(page,'힌트 닫기').click()
  expect(s.clips??0).toBe(before)
  await page.getByLabel('내 답').fill('jump')
  await button(page,'확인').click()
  await expect(page.locator('.result-label')).toHaveText('정답이에요!')
  await expect(page.locator('.solution strong').first()).toHaveText('jump')
 }
 expect(remaining.size).toBe(0)
})

test('T05 P02 and promotion survive packaging, an unlisted wrong answer uses only the disclosed dictionary',async({page})=>{
 const requests:unknown[]=[]
 const s=await install(page,{...state(),dictionary:requests})
 await enter(page)
 await page.getByRole('link',{name:'학습',exact:true}).click()
 await expect(page.locator('.promotion-count')).toContainText('0 / 773개')
 await page.getByLabel('주제 직접 입력').fill('teacher')
 for(const name of ['객관식','영어 → 한국어'])await button(page,name).click()
 const exact=page.getByRole('button',{name:/정확히 일치/})
 if(await exact.isVisible())await exact.click()
 await button(page,'1문제 시작하기').click()
 await expect(page.locator('.prompt')).toHaveText('선생님(교사)')
 await expect(page.locator('.exercise')).toContainText('Microsoft 사전으로 자동 전송')
 await page.getByLabel('내 답').fill('atom')
 expect(requests).toEqual([])
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await expect(page.locator('.answer-meaning')).toContainText('원자')
 await expect(page.locator('.answer-meaning')).toContainText('Microsoft Translator 자동 번역')
 expect(requests).toEqual([{text:'atom'}])
 await page.reload()
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await expect(page.locator('.answer-meaning')).not.toContainText('Microsoft Translator')
 expect(requests).toHaveLength(1)
 expect(JSON.stringify(s.documents)).not.toContain('원자')
})

test('T05 verified grade range and selectors, private cache and no preview or admin controls',async({page},info)=>{
 const s=await install(page)
 await enter(page)
 await expect(page.getByText('입문 단어 익히기')).toBeVisible()
 await expect(page.getByText(/Pre-A1 · 검증된/)).toBeVisible()
 expect(s.packs).toBe(1)
 await page.screenshot({path:'.local/study-'+info.project.name+'.png',fullPage:true})
 await page.getByRole('link',{name:'학습',exact:true}).click()
 const select=page.locator('select').filter({has:page.locator('option[value="6"]')}).first()
 for(let n=0;n<7;n++){
  const option=select.locator('option[value="'+n+'"]')
  await expect(option).toBeEnabled()
  await expect(option).not.toContainText('준비 중')
 }
 await expect(page.getByText(/검토 중 포함/)).toHaveCount(0)
 await button(page,'설정').click()
 await expect(page.getByText('초대 관리')).toHaveCount(0)
 await expect(page.getByText('이메일로 로그인',{exact:true})).toHaveCount(0)
 await expect(page.getByText('오프라인 이용 기한',{exact:false})).toBeVisible()
 await expect(page.locator('#account')).toContainText('Dayling 정식판 · '+release.app)
 await expect(page.locator('#account')).not.toContainText(release.id.slice(0,8))
 await expect(page.locator('#account')).toContainText('Pre-A1 ~ C2')
})

// Use the packaged app, isolated accounts and a simulated speech API. These
// runs exercise fallback and persistence, never the hardware evidence files.
for(const retry of [false,true]){
 test('T06 installed phone keeps one typed answer after '+(retry?'two transcripts and denial':'first-use denial'),{tag:'@phone-only'},async({page})=>{
  test.setTimeout(90000)
  await page.addInitScript(two=>{
   const query=window.matchMedia.bind(window)
   window.matchMedia=text=>query(text==='(display-mode: standalone)'?'(min-width: 1px)':text)
   let calls=0
   class Voice {
    onstart?:()=>void
    onresult?:(event:{results:{transcript:string}[][]})=>void
    onerror?:(event:{error:string})=>void
    onend?:()=>void
    abort(){}
    stop(){this.onend?.()}
    start(){
     const n=++calls
     setTimeout(()=>{
      if(!two||n>2){this.onerror?.({error:'not-allowed'});return}
      this.onstart?.()
      this.onresult?.({results:[[{transcript:n===1?'Hello':'Good morning'}]]})
      this.onend?.()
     },30)
    }
   }
   Object.defineProperty(window,'SpeechRecognition',{value:Voice,configurable:true})
  },retry)
  const s=await install(page)
  const attempts=()=>Object.keys(s.documents).filter(k=>k.startsWith('attempts/'))
  await enter(page)
  await button(page,'설정').click()
  await expect(page.getByText('홈 화면 앱으로 실행 중',{exact:true})).toBeVisible()
  await page.getByRole('link',{name:'홈',exact:true}).click()
  await button(page,'말하기').click()
  const mic=button(page,'말하기 시작')
  await mic.click()
  await button(page,'동의하고 말하기').click()
  if(retry){
   await expect(page.locator('.speech p')).toHaveText('Hello')
   await mic.click()
   await expect(page.locator('.speech p')).toHaveText('Good morning')
   await mic.click()
  }
  await expect(page.locator('.speech p')).toContainText('마이크 접근이 꺼져')
  await button(page,'입력 문제로 바꾸기').click()
  const answer=page.locator('.exercise textarea')
  await expect(answer).toHaveValue(retry?'Good morning':'')
  expect(attempts()).toEqual([])
  await answer.fill('An example sentence.')
  await button(page,'확인').click()
  const label=page.locator('.result-label')
  await expect(label).toBeVisible()
  const result=await label.innerText()
  await page.evaluate(()=>{
   window.dispatchEvent(new Event('pagehide'))
   window.dispatchEvent(new Event('pageshow'))
  })
  await expect(label).toHaveText(result)
  await expect.poll(attempts).toHaveLength(1)
  const ids=attempts()
  await page.reload({waitUntil:'domcontentloaded'})
  await expect(label).toHaveText(result,{timeout:25000})
  await button(page,'학습 나가기').click()
  await button(page,'저장하고 나가기').click()
  await expect(page.getByText('1문제',{exact:true})).toBeVisible()
  await button(page,'설정').click()
  await button(page,'지금 동기화').click()
  await expect(page.locator('#account')).toContainText('미전송 0건')
  expect(attempts()).toEqual(ids)
  expect(s.requests).toBe(2)
 })
}

async function offline(page:Page,s:State,value=true){
 s.offline=value
 await setPhoneOffline(page.context(),value)
 await expect.poll(()=>page.evaluate(()=>navigator.onLine)).toBe(!value)
}
async function packageTime(page:Page){
 return page.evaluate(async()=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open('dayling-packages')
   req.onsuccess=()=>resolve(req.result)
   req.onerror=reject
  })
  const req=db.transaction('version').objectStore('version').get('running')
  return new Promise<number>((resolve,reject)=>{
   req.onsuccess=()=>{db.close();resolve(req.result?.lease?.localStart??0)}
   req.onerror=reject
  })
 })
}
async function ready(page:Page){
 await expect.poll(()=>page.evaluate(()=>globalThis.daylingAccess?.status().ready)).toBe(true)
}
test('T04 T08 installed entry reopens offline for 167h59 but blocks at 168h and leaves local input', {tag:'@phone-offline'},async({page})=>{
 const s=await install(page)
 await enter(page)
 await ready(page)
 await offline(page,s)
 await button(page,'학습 시작하기').click()
 const choice=page.locator('.choices button').first()
 await choice.click()
 await expect(choice).toHaveAttribute('aria-pressed','true')
 const value=await choice.textContent()
 await page.evaluate(()=>globalThis.daylingAccess?.flush?.())
 const since=await packageTime(page)
 expect(since).toBeGreaterThan(0)
 await page.addInitScript(t=>{Date.now=()=>t},since+168*3600000-60000)
 await page.reload()
 await expect(choice).toHaveAttribute('aria-pressed','true')
 expect(await choice.textContent()).toBe(value)
 expect(await packageTime(page)).toBe(since)
 expect(s.packs).toBe(1)
 await page.evaluate(t=>{Date.now=()=>t;window.dispatchEvent(new Event('offline'))},since+168*3600000)
 await expect(page.getByText(/인터넷에 연결해 이용 권한/)).toBeVisible()
 await expect(choice).toBeHidden()
 expect(await packageTime(page)).toBe(since)
})
test('T08 reconnect checks permission before uploading offline work, locks on refusal', {tag:'@phone-offline'},async({page})=>{
 const s=await install(page)
 await enter(page)
 await ready(page)
 await offline(page,s)
 await button(page,'학습 시작하기').click()
 await page.locator('.choices button').first().click()
 await button(page,'확인').click()
 await expect(button(page,'다음')).toBeVisible()
 await page.evaluate(()=>globalThis.daylingAccess?.flush?.())
 const syncs=s.syncs
 s.allowed=false
 await offline(page,s,false)
 await expect(page.getByRole('alert')).toContainText('이용 권한이 없어요')
 await expect(page.locator('#root')).toBeHidden()
 await expect.poll(()=>packageTime(page)).toBe(0)
 expect(s.syncs).toBe(syncs)
 expect(s.packs).toBe(1)
 const parts=await page.evaluate(async()=>new Promise<string>(resolve=>{
  const open=indexedDB.open('dayling')
  open.onsuccess=()=>{
   const req=open.result.transaction('profiles').objectStore('profiles').getAll()
   req.onsuccess=()=>{open.result.close();resolve(JSON.stringify(req.result))}
  }
 }))
 expect(parts).toContain('"kind":"attempts"')
})
test('T04 T10 partial download is never installed, retry verifies the file, logout hides the package',async({page})=>{
 const s=await install(page)
 s.corrupt=true
 await requestCode(page)
 await code(page)
 await expect(page.getByRole('alert')).toContainText('파일')
 expect(await packageTime(page)).toBe(0)
 s.corrupt=false
 await button(page,'다시 확인').click()
 await button(page,'설정').click()
 await button(page,'로그아웃').click()
 await page.getByRole('dialog').getByRole('button',{name:'로그아웃'}).click()
 await expect(page.getByText('초대받은 이메일로 시작해요')).toBeVisible()
 expect(await packageTime(page)).toBe(0)
 await page.reload()
 await expect(button(page,'인증번호 받기')).toBeVisible()
 expect(s.packs).toBe(2)
})
test('T12 copied details contain no sign-in, profile or answer data',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async(text:string)=>sessionStorage.setItem('test-clip',text)}}))
 await install(page)
 await enter(page)
 await button(page,'학습 시작하기').click()
 await page.locator('.choices button').first().click()
 await button(page,'학습 나가기').click()
 await button(page,'오류 정보 복사').click()
 const copy=await page.evaluate(()=>sessionStorage.getItem('test-clip'))
 expect(copy).toMatch(/^Dayling [\w.-]+ · 자료 [\w.-]+\n등급 Pre-A1\n유형 객관식\n문항 base-[a-z0-9-]+$/)
 await button(page,'저장하고 나가기').click()
 await button(page,'설정').click()
 await button(page,'오류 정보 복사').click()
 expect(await page.evaluate(()=>sessionStorage.getItem('test-clip'))).toBe(copy)
})
test('T12 service failure retains unsent changes, the same account retries',async({page})=>{
 const s=await install(page)
 await enter(page)
 await button(page,'설정').click()
 s.limit=true
 await page.getByLabel('표시 이름').fill('저장 확인')
 await button(page,'이름 저장').click()
 await button(page,'지금 동기화').click()
 await expect(page.getByText(/동기화 보류/).first()).toBeVisible({timeout:24000})
 expect(JSON.stringify(s.documents)).not.toContain('저장 확인')
 s.limit=false
 await button(page,'지금 동기화').click()
 await expect.poll(()=>JSON.stringify(s.documents)).toContain('저장 확인')
})

async function currentWord(page:Page){
 return await page.evaluate(async()=>{
  await globalThis.daylingAccess!.flush?.()
  const open=indexedDB.open('dayling')
  return await new Promise<{item:string,sense:string,choices:string[]}>((resolve,reject)=>{
   open.onerror=reject
   open.onsuccess=()=>{
    const read=open.result.transaction('profiles').objectStore('profiles').getAll()
    read.onsuccess=()=>{
     open.result.close()
     const id=decodeURIComponent(location.hash.split('/')[1])
     const pieces=read.result.filter(row=>row.id===id&&(row.kind==='session'||row.kind==='questions'))
     const data=Object.assign({},...pieces.map(row=>row.data))
     if(pieces.length!==2||!data.queue?.[data.cursor])return reject(Error('현재 학습 세트가 없어요.'))
     resolve(data.queue[data.cursor])
    }
   }
  })
 })
}
let packaged:StudyMaterial|undefined
function packagedMaterial(){
 if(packaged)return packaged
 const zip=unzipSync(readFileSync(path+'/assets/restricted/'+release.id+'.zip'),{filter:f=>f.name==='material.json'})
 packaged=JSON.parse(new TextDecoder().decode(zip['material.json'])) as StudyMaterial
 return packaged
}
test('T05 T10 a private Pre-A1 word reassessment reaches an existing A1 client without replacing its work',async({page})=>{
 test.setTimeout(100000)
 const server=await install(page)
 const profile=initialProfile()
 profile.prefs.config.grade=0
 profile.prefs.assessed=0
 profile.prefs.updated=Date.now()
 const vocabulary=packagedMaterial().items.filter(i=>i.level===1)
 const words=vocabulary.flatMap(i=>(i.senses??[i]).filter(s=>(s.priorGrade===undefined?s.grade:s.priorGrade)===0)
  .map(s=>({item:i.id,sense:s.ko})))
 expect(words).toHaveLength(264)
 const done=begin('이전 단어 학습',words.map((word,n)=>({...word,id:randomUUID(),
  type:(['meaning','spelling','dictate'] as const)[n%3],retry:0,choices:[],words:[],gap:0})))
 server.documents.prefs=profile.prefs
 server.documents['sessions/'+done.id]={...done,cursor:words.length-1,finished:Date.now()}
 for(const [i,q] of done.queue.entries()){
  const id=randomUUID()
  server.documents['attempts/'+id]={id,qid:q.id,session:done.id,item:q.item,sense:q.sense,type:q.type,
   retry:0,answer:'practice',time:i+1,updated:i+1,rating:3,result:'correct',hint:false,duration:1,assessment:false}
 }
 server.documents['meta/'+words[0].item]={...emptyMeta(),updated:1,manual:4,saved:true,memo:'preserve'}
 server.revision++
 await enter(page)
 await ready(page)
 const learn=page.getByRole('link',{name:'학습',exact:true})
 const panel=page.locator('.promotion')
 await learn.click()
 await expect(panel).toContainText('단어 · A1')
 await button(page,'설정').click()
 await expect(button(page,'지금 동기화')).toBeEnabled()
 const slot='meta/@dayling-course-v1-1-0-0'
 server.documents[slot]={...emptyMeta(),updated:Date.now(),tags:['stay','@dayling-reassess-words-v2:'+person.id]}
 const snapshot=structuredClone(server.documents)
 server.revision++
 const syncs=server.syncs
 await button(page,'지금 동기화').click()
 await expect.poll(()=>server.syncs).toBeGreaterThan(syncs)
 await expect(page.locator('#account')).toContainText('미전송 0건')
 await learn.click()
 const check=async()=>{
  await expect(panel).toContainText('단어 · Pre-A1')
  await expect(panel).toContainText('251 / 773개')
  await expect(panel).toContainText('이전에 푼 단어도 진도에 포함돼요.')
  await expect(button(page,'A1 승급 선택하기')).toHaveCount(0)
  await expect(button(page,'남은 522개만 풀기')).toBeVisible()
 }
 await check()
 await page.reload()
 await ready(page)
 await check()
 expect(server.documents).toEqual(snapshot)
 await button(page,'남은 522개만 풀기').click()
 await expect(page.getByRole('button',{name:'학습 나가기'})).toBeVisible()
})
for(const [grade,name] of grades.entries()){
 test('T05 '+name+' opens an approved meaning, grades it and keeps the same review and notebook entry',async({page})=>{
  test.setTimeout(95000)
  const s=await install(page)
  await enter(page)
  const link=(name:string)=>page.getByRole('link',{name,exact:true})
  if(grade>=3){
   await button(page,'설정').click()
   await page.getByLabel('미국식 영어 음성').selectOption({label:'Dayling 미디어 음성'})
  }
  await link('학습').click()
  await page.getByLabel('어휘 수준').selectOption(String(grade))
  await link('홈').click()
  if(grade!==0)await expect(page.locator('.hero')).toContainText('직접 선택한 '+name)
  await button(page,'학습 시작하기').click()
  await expect(page.locator('.choices button')).toHaveCount(4)
  const word=await currentWord(page)
  const item=packagedMaterial().items.find(i=>i.id===word.item)!
  expect(item?.level).toBe(1)
  const meaning=(item.senses??[item]).find(i=>i.ko===word.sense)
  expect(meaning?.grade??(meaning?item.grade:undefined)).toBe(grade)
  const wrong=word.choices.findIndex(v=>v!==word.sense)
  expect(wrong).toBeGreaterThanOrEqual(0)
  await page.locator('.choices button').nth(wrong).click()
  await button(page,'확인').click()
  await expect(page.locator('.solution')).toContainText(word.sense)
  await button(page,'단어장에 저장').click()
  await button(page,'자세한 해설').click()
  await expect(page.locator('.example-text').first()).toBeVisible()
  await button(page,'해설 닫기').click()
  await button(page,'학습 나가기').click()
  await button(page,'저장하고 나가기').click()
  await link('단어장').click()
  const row=page.locator('.entry[data-list-row="'+item.id+'"]')
  await expect(row.locator('.entry-main')).toContainText(word.sense)
  await page.getByText('전체 자료',{exact:true}).first().click()
  await page.getByLabel('단어장 검색').fill(item.en)
  await expect(row.locator('.entry-main strong')).toHaveText(item.en)
  if((process.env.DAYLING_CANDIDATE||existsSync(audioPack(tracksPerFile)))&&grade>=3){
   const before=s.clips??0
   await row.getByRole('button',{name:'발음 듣기',exact:true}).click()
   await expect.poll(()=>s.clips??0).toBeGreaterThan(before)
  }
  await link('복습').click()
  await button(page,'오답노트').click()
  await expect(page.locator('.entry-main')).toContainText(word.sense)
  await button(page,'이 문제 복습').click()
  await expect(page.locator('.choices button')).toHaveCount(4)
  const retry=await currentWord(page)
  expect(retry).toMatchObject({item:item.id,sense:word.sense})
  const correct=retry.choices.indexOf(word.sense)
  expect(correct).toBeGreaterThanOrEqual(0)
  await expect(page.locator('.choices button').nth(correct)).toContainText(word.sense)
  await page.locator('.choices button').nth(correct).click()
  await button(page,'확인').click()
  await expect(page.locator('.result-label')).toHaveText('정답이에요!')
  await page.evaluate(()=>globalThis.daylingAccess!.flush?.())
  await page.reload()
  await expect(page.locator('.result-label')).toHaveText('정답이에요!',{timeout:25000})
  await expect.poll(()=>Object.keys(s.documents).filter(k=>k.startsWith('attempts/')).length).toBe(2)
  expect(s.requests).toBe(2)
 })
}

test('T05 diagnostic respects the current release ceiling and avoids repeats',async({page})=>{
 const s=await install(page)
 await enter(page)
 await button(page,'실력 진단').click()
 await expect(page.getByRole('dialog')).toContainText('검증된 어휘만 포함해요.')
 await page.getByRole('button',{name:/진단 시작하기/}).click()
 const seen=new Set<string>()
 for(let i=0;i<14;i++){
  await expect(page.locator('.study-nav strong')).toHaveText((i+1)+' / 14')
  await expect(page.locator('.choices button')).toHaveCount(4)
  const question=await currentWord(page)
  expect(seen.has(question.item)).toBe(false)
  seen.add(question.item)
  await page.locator('.choices button').filter({hasText:new RegExp('^\\s*\\d\\s*'+question.sense.replace(/[.*+?^$()|[\]\\]/g,'\\$&')+'\\s*$')}).click()
  await button(page,'확인').click()
 }
 await expect(page.locator('.score')).toHaveText('C2')
 const ceiling=page.getByText(/베타에서 확인할 수 있는 최고 수준은 A2예요/)
 await expect(ceiling).toHaveCount(0)
 expect(s.requests).toBe(2)
})
// Keep a real bidirectional round trip in the online desktop suite. No
// connectivity override is applied to either browser context in this test.
test('T07 PC and phone transfer a score and a note back and forth online without duplicating either',{tag:'@pc-online'},async({page,browser})=>{
 test.setTimeout(100000)
 const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const s=state()
 const sync=async(p:Page)=>{
  expect(await p.evaluate(()=>navigator.onLine)).toBe(true)
  await button(p,'설정').click()
  const before=s.syncs
  await button(p,'지금 동기화').click()
  await expect.poll(()=>s.syncs).toBeGreaterThan(before)
  await expect(p.locator('#account')).toContainText('미전송 0건')
  await expect(button(p,'지금 동기화')).toBeEnabled()
  await p.getByRole('link',{name:'홈',exact:true}).click()
 }
 const openNote=async(p:Page)=>{
  await p.getByRole('link',{name:'단어장',exact:true}).click()
  await expect(p.locator('.entry-main')).toHaveCount(1)
  await p.locator('.entry-main').click()
 }
 const oneScore=async(p:Page)=>{
  await expect(p.getByText('1문제',{exact:true})).toBeVisible()
  await expect(p.locator('.hero')).toContainText('1문제 완료')
 }
 try{
  await install(page,s)
  await enter(page)
  await button(page,'학습 시작하기').click()
  await expect(page.locator('.choices button')).toHaveCount(4)
  const q=await currentWord(page)
  const wrong=q.choices.findIndex(v=>v!==q.sense)
  expect(wrong).toBeGreaterThanOrEqual(0)
  await page.locator('.choices button').nth(wrong).click()
  await button(page,'확인').click()
  await button(page,'단어장에 저장').click()
  await button(page,'학습 나가기').click()
  await button(page,'저장하고 나가기').click()
  await sync(page)
  await install(phone,s)
  await enter(phone)
  await oneScore(phone)
  await openNote(phone)
  await phone.getByRole('button',{name:/폴더 · 메모 편집/}).click()
  await phone.getByLabel('개인 메모').fill('휴대폰에서 저장한 메모')
  await phone.getByRole('dialog').getByRole('button',{name:'단어장에 저장',exact:true}).last().click()
  await sync(phone)
  for(const p of [page,phone,page]){
   await sync(p)
   await oneScore(p)
   await openNote(p)
   await expect(p.getByText('휴대폰에서 저장한 메모',{exact:true})).toHaveCount(1)
   await button(p,'닫기').click()
   await p.getByRole('link',{name:'복습',exact:true}).click()
   await button(p,'오답노트').click()
   await expect(p.locator('.entry-main')).toHaveCount(1)
   await expect(p.locator('.entry-main')).toContainText(q.sense)
   await p.getByRole('link',{name:'홈',exact:true}).click()
  }
  const entries=(prefix:string)=>Object.entries(s.documents).filter(([k])=>k.startsWith(prefix+'/')).map(([,v])=>v)
  expect(entries('attempts')).toMatchObject([{result:'wrong',item:q.item}])
  expect(entries('meta')).toMatchObject([{memo:'휴대폰에서 저장한 메모'}])
  expect(s.offline).toBe(false)
 }finally{await phone.close()}
})

test('T07 two simulated phones submit offline then reconnect in reverse order and preserve notes and first score', {tag:'@phone-offline'},async({page,browser})=>{
 test.setTimeout(100000)
 const other=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const s=state()
 const settled=async(p:Page)=>{
  await expect(p.locator('#account')).toContainText('미전송 0건')
  await expect(p.locator('#account')).toContainText('최종 완료')
  await expect(button(p,'지금 동기화')).toBeEnabled()
 }
 const sync=async(p:Page)=>{
  const n=s.syncs
  await button(p,'지금 동기화').click()
  await expect.poll(()=>s.syncs).toBeGreaterThan(n)
  await settled(p)
 }
 const home=(p:Page)=>p.getByRole('link',{name:'홈',exact:true}).click()
 const leave=async(p:Page)=>{
  await button(p,'학습 나가기').click()
  await button(p,'저장하고 나가기').click()
  await expect(button(p,'이어서 학습하기')).toBeVisible()
 }
 try{
  await install(page,s)
  await enter(page)
  await button(page,'단어장에 저장').click()
  await button(page,'학습 시작하기').click()
  await leave(page)
  await button(page,'설정').click()
  await sync(page)
  await install(other,s)
  await enter(other)
  await expect(button(other,'이어서 학습하기')).toBeVisible()
  await home(page)
  for(const p of [page,other]){
   await button(p,'이어서 학습하기').click()
   await expect(p.locator('.choices button')).toHaveCount(4)
  }
  expect(await page.locator('.choices button').allTextContents()).toEqual(await other.locator('.choices button').allTextContents())
  for(const [index,p] of [page,other].entries()){
   await offline(p,s)
   await p.locator('.choices button').nth(index).click()
   await button(p,'확인').click()
   await expect(p.locator('.result-label')).toBeVisible()
   await leave(p)
   if(index){
    await p.getByRole('link',{name:'단어장'}).click()
    await p.locator('.entry-main').first().click()
    await p.getByRole('button',{name:/폴더 · 메모 편집/}).click()
    await p.getByLabel('개인 메모').fill('오프라인에서 적은 메모')
    await p.getByRole('dialog').getByRole('button',{name:'단어장에 저장',exact:true}).last().click()
   }
   await button(p,'설정').click()
   await expect(p.locator('#account')).toContainText(/미전송 [1-9]\d*건/)
  }
  for(const p of [other,page]){
   await offline(p,s,false)
   await settled(p)
  }
  for(const p of [other,page,other])await sync(p)
  const entries=(prefix:string)=>Object.entries(s.documents).filter(([key])=>key.startsWith(prefix+'/')).map(([,v])=>v)
  const attempts=entries('attempts') as {id:string,qid:string,time:number,answer:string}[]
  expect(attempts).toHaveLength(2)
  expect(attempts[0].qid).toEqual(attempts[1].qid)
  expect(attempts[0].answer).not.toEqual(attempts[1].answer)
  const first=attempts.sort((a,b)=>a.time-b.time)[0]
  expect(entries('sessions')).toMatchObject([{submitted:first.id}])
  expect(entries('meta')).toMatchObject([{memo:'오프라인에서 적은 메모'}])
  for(const p of [page,other]){
   await home(p)
   await expect(p.getByText('1문제',{exact:true})).toBeVisible()
   await p.getByRole('link',{name:'단어장'}).click()
   await p.locator('.entry-main').first().click()
   await expect(p.getByText('오프라인에서 적은 메모')).toBeVisible()
  }
 }finally{await other.close()}
})

test('T10 keeps all seven grades together, survives a failed update and rolls back without losing a draft',async({page})=>{
 test.setTimeout(90000)
 const s=await install(page)
 await enter(page)
 await ready(page)
 // Use C2 because the new B2 additions need not exist on rollback. A separate
 // rollback below deliberately uses a word unique to the newer edition.
 await page.getByRole('link',{name:'학습',exact:true}).click()
 await page.getByLabel('어휘 수준').selectOption('6')
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await expect(page.locator('.hero')).toContainText('직접 선택한 C2')
 await button(page,'학습 시작하기').click()
 const marked=page.locator('.choices button').nth(2)
 await marked.click()
 const answer=await marked.textContent()
 const original=page.url()
 await page.evaluate(()=>globalThis.daylingAccess?.flush?.())
 const prior=JSON.parse(readFileSync(switchPath()+'/test.json','utf8')) as Release
 s.upgrade=prior
 s.corrupt=true
 await page.evaluate(()=>globalThis.daylingAccess!.check())
 await expect(marked).toHaveAttribute('aria-pressed','true')
 expect(await page.evaluate(()=>globalThis.daylingAccess!.status().issue)).toContain('이전 버전')
 const listenDuringSwitch=async()=>{
  const received=await page.evaluate(async()=>{
   const api=globalThis.daylingAccess!
   return (await api.audio!(0,new AbortController().signal))?.size??0
  })
  expect(received).toBe(0)
  expect(s.staleClips??0).toBe(0)
  await expect(marked).toHaveAttribute('aria-pressed','true')
 }
 await listenDuringSwitch()
 s.corrupt=false
 await page.evaluate(()=>globalThis.daylingAccess!.check())
 expect(page.url()).toBe(original)
 expect(await page.evaluate(()=>globalThis.daylingAccess!.status())).toMatchObject({version:{scope:release.scope},update:true})
 await listenDuringSwitch()
 await page.reload()
 await expect(marked).toHaveAttribute('aria-pressed','true')
 expect(await marked.textContent()).toBe(answer)
 expect(await page.evaluate(()=>globalThis.daylingAccess!.status().version)).toEqual(prior)
 if(existsSync(audioPack(0,prior.id))){
  const bytes=await page.evaluate(async()=>(
   await globalThis.daylingAccess!.audio!(0,new AbortController().signal))?.size)
  const bucket=Uint8Array.from(readFileSync(audioPack(0,prior.id))).buffer
  expect(bytes).toBe(packTrack(bucket,0)!.byteLength)
  expect(s.staleClips??0).toBe(0)
 }
 await button(page,'학습 나가기').click()
 await button(page,'저장하고 나가기').click()
 await page.getByRole('link',{name:'학습',exact:true}).click()
 const select=page.locator('select').filter({has:page.locator('option[value="6"]')}).first()
 expect(prior.scope).toBe('all')
 for(let n=0;n<7;n++)await expect(select.locator('option[value="'+n+'"]')).toBeEnabled()
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await button(page,'이어서 학습하기').click()
 await page.locator('.choices button').last().click()
 await page.evaluate(()=>globalThis.daylingAccess!.flush?.())
 s.upgrade=undefined
 await page.evaluate(()=>globalThis.daylingAccess!.check())
 await page.reload()
 await expect(page.locator('.choices button').last()).toHaveAttribute('aria-pressed','true')
 expect(await page.evaluate(()=>globalThis.daylingAccess!.status().version)).toEqual(release)
 expect(s.staleClips??0).toBe(0)
})

// An earlier release must keep an unavailable set in storage without
// showing a different prompt. Include a completed promotion that can no
// longer be inferred after the previous client saves a preference.
test('T10 an added word, an unfinished answer and a chosen promotion survive an old-client settings write',async({page})=>{
 test.setTimeout(110000)
 const s=await install(page)
 await enter(page)
 await ready(page)
 const backup=initialProfile()
 const materials=packagedMaterial().items.filter(i=>i.level===1)
 const words=materials.flatMap(i=>(i.senses??[i]).filter(s=>s.grade===0).map(s=>({item:i.id,sense:s.ko})))
 expect(words.length).toBe(773)
 const tasks=['meaning','dictate','spelling'] as const
 const done=begin('학습 완료',words.map((word,i)=>({...word,id:'q-'+i,type:tasks[i%3],gap:0,retry:0,choices:[],words:[]})))
 backup.sessions[done.id]={...done,finished:1,cursor:words.length-1}
 for(const [i,q] of done.queue.entries()){
  const id='p2-'+randomUUID()
  backup.attempts[id]={id,qid:q.id,session:done.id,item:q.item,sense:q.sense,type:q.type,retry:0,
   answer:'practice',time:i+1,updated:i+1,rating:3,result:'correct',hint:false,duration:1,assessment:false}
 }
 backup.prefs.decisions=[{level:1,start:0,grade:0,choice:'advance',carry:[],anchor:Object.keys(backup.attempts).at(-1)!,at:words.length+1}]
 const previousZip=unzipSync(readFileSync(switchPath()+'/test.zip'),{filter:f=>f.name==='material.json'})
 const old=JSON.parse(new TextDecoder().decode(previousZip['material.json'])) as StudyMaterial
 const existing=new Set(old.items.map(i=>i.id))
 const added=words.find(i=>!existing.has(i.item))
 if(['v1.2.0','v1.4.0'].includes(release.app))expect(added).toBeTruthy()
 const chosen=added??words[0]
 const draft=begin('저장한 새 단어',[{...chosen,id:'new-word',type:'spelling',retry:0,gap:0,words:[],choices:[]}])
 draft.draft='unfinished'
 backup.sessions[draft.id]=draft
 await button(page,'설정').click()
 await page.getByLabel('백업 파일').setInputFiles({name:'history.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))})
 await page.getByText('백업의 설정도 가져오기').click()
 await button(page,'계정에 합치기').click()
 const checkChoice=async()=>{
  await page.getByRole('link',{name:'학습',exact:true}).click()
  await expect(page.locator('.promotion')).toContainText('단어 · A1')
 }
 const sync=async()=>{
  await button(page,'설정').click()
  await expect(button(page,'지금 동기화')).toBeEnabled()
  const n=s.syncs
  await button(page,'지금 동기화').click()
  await expect.poll(()=>s.syncs).toBeGreaterThan(n)
  await expect(page.locator('#account')).toContainText('미전송 0건')
 }
 await expect(button(page,'이어서 학습하기')).toBeVisible()
 await checkChoice()
 await sync()
 const snapshot=()=>Object.fromEntries(Object.entries(s.documents).filter(([key])=>/^(?:attempts|sessions|meta)\//.test(key)))
 const records=structuredClone(snapshot())
 expect(Object.keys(records).filter(k=>k.startsWith('attempts/'))).toHaveLength(words.length)
 expect(Object.keys(records).filter(k=>k.startsWith('meta/@dayling-course-'))).toHaveLength(1)
 const swap=async(edition?:Release)=>{
  s.upgrade=edition
  await page.evaluate(()=>globalThis.daylingAccess!.check())
  expect(await page.evaluate(()=>globalThis.daylingAccess!.status().update)).toBe(true)
  await page.reload()
  await ready(page)
  await expect(page.locator('#account')).toBeVisible()
  expect(await page.evaluate(()=>globalThis.daylingAccess!.status().version)).toEqual(edition??release)
 }
 await swap(JSON.parse(readFileSync(switchPath()+'/test.json','utf8')))
 if(added){
  await page.evaluate(id=>{location.hash='study/'+id},draft.id)
  await expect(page.getByText('학습 기록을 찾지 못했어요')).toBeVisible()
  await expect(page.getByLabel('내 답')).toHaveCount(0)
  await button(page,'홈으로').click()
  await expect(button(page,'이어서 학습하기')).toHaveCount(0)
  await button(page,'설정').click()
 }
 await page.getByLabel('표시 이름').fill('이전 앱')
 await button(page,'이름 저장').click()
 await sync()
 await expect.poll(()=>JSON.stringify(s.documents.prefs)).toContain('이전 앱')
 expect(snapshot()).toEqual(records)
 await swap()
 await checkChoice()
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await button(page,'이어서 학습하기').click()
 await expect(page.getByLabel('내 답')).toHaveValue(draft.draft)
 expect(await currentWord(page)).toMatchObject(chosen)
 expect(snapshot()).toEqual(records)
})

// The preview at slot zero is the same after a word-voice update. Compare
// the bytes of the following vocabulary track on both sides of the switch.
// A minimal rehearsal without a voice cache contains only the preview.
async function checkEditionAudio(page:Page,edition:Release){
 const group=Uint8Array.from(readFileSync(audioPack(0,edition.id))).buffer
 const index=packTrack(group,1)?1:0
 if(process.env.DAYLING_CANDIDATE)expect(index).toBe(1)
 const expected=packTrack(group,index)!
 const actual=await page.evaluate(async slot=>{
  const clip=await globalThis.daylingAccess!.audio!(slot,new AbortController().signal)
  return clip&&Array.from(new Uint8Array(await clip.arrayBuffer()))
 },index)
 expect(actual).toEqual(Array.from(new Uint8Array(expected)))
}
if(earlier)test('T10 updating from the actual earlier package retains sign-in, score and draft',async({page})=>{
 test.setTimeout(90000)
 const s=await install(page)
 s.upgrade=earlier.release
 await enter(page)
 await ready(page)
 const requests=s.requests
 expect(requests).toBe(2)
 expect(await page.evaluate(()=>globalThis.daylingAccess!.status().version)).toEqual(earlier.release)
 await checkEditionAudio(page,earlier.release)
 await button(page,'학습 시작하기').click()
 await page.locator('.choices button').first().click()
 await button(page,'확인').click()
 await button(page,'다음').click()
 const attempts=()=>Object.entries(s.documents).filter(([key])=>key.startsWith('attempts/'))
 await expect.poll(()=>attempts().length,{timeout:18000}).toBe(1)
 const first=structuredClone(attempts())
 const picked=page.getByRole('textbox',{name:'내 답'})
 const label='unfinished answer'
 await picked.fill(label)
 const url=page.url()
 await page.evaluate(()=>globalThis.daylingAccess!.flush?.())
 s.upgrade=undefined
 s.corrupt=true
 await page.evaluate(()=>globalThis.daylingAccess!.check())
 await expect(picked).toHaveValue(label)
 expect(await page.evaluate(()=>globalThis.daylingAccess!.status().issue)).toContain('이전 버전')
 s.corrupt=false
 await page.evaluate(()=>globalThis.daylingAccess!.check())
 expect(await page.evaluate(()=>globalThis.daylingAccess!.status())).toMatchObject({version:earlier.release,update:true})
 await page.reload()
 await expect(picked).toHaveValue(label,{timeout:25000})
 expect(page.url()).toBe(url)
 expect(await page.evaluate(()=>globalThis.daylingAccess!.status().version)).toEqual(release)
 await checkEditionAudio(page,release)
 expect(s.staleClips??0).toBe(0)
 expect(s.requests).toBe(requests)
 await button(page,'확인').click()
 await expect.poll(()=>attempts().length,{timeout:18000}).toBe(2)
 expect(attempts()).toContainEqual(first[0])
})

test('T10 retains a graded C2 answer through a rollback, a new sync and reopening all grades',async({page})=>{
 test.setTimeout(100000)
 const s=await install(page)
 await enter(page)
 await ready(page)
 await page.getByRole('link',{name:'학습',exact:true}).click()
 await page.getByLabel('어휘 수준').selectOption('6')
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await expect(page.locator('.hero')).toContainText('직접 선택한 C2')
 await button(page,'학습 시작하기').click()
 const first=page.locator('.choices button').first()
 await first.click()
 const lesson=new URL(page.url()).hash
 await button(page,'확인').click()
 const label=page.locator('.result-label')
 await expect(label).toBeVisible()
 const result=await label.innerText()
 await button(page,'학습 나가기').click()
 await button(page,'저장하고 나가기').click()
 await button(page,'설정').click()
 const sync=async()=>{
  await expect(button(page,'지금 동기화')).toBeEnabled()
  const n=s.syncs
  await button(page,'지금 동기화').click()
  await expect.poll(()=>s.syncs).toBeGreaterThan(n)
  await expect(page.locator('#account')).toContainText('미전송 0건')
 }
 await sync()
 const attempts=()=>Object.entries(s.documents).filter(([key])=>key.startsWith('attempts/'))
 const previous=structuredClone(attempts())
 expect(previous).toHaveLength(1)
 const swap=async(edition?:Release)=>{
  s.upgrade=edition
  await page.evaluate(()=>globalThis.daylingAccess!.check())
  expect(await page.evaluate(()=>globalThis.daylingAccess!.status().update)).toBe(true)
  await page.reload()
  await ready(page)
  expect(await page.evaluate(()=>globalThis.daylingAccess!.status().version)).toEqual(edition??release)
  // The package can be ready before React has mounted the reloaded
  // settings route. Navigate only after the restored view is available.
  await expect(page.locator('#account')).toBeVisible()
  await page.evaluate(hash=>{location.hash=hash},lesson)
 }
 const prior=JSON.parse(readFileSync(switchPath()+'/test.json','utf8')) as Release
 await swap(prior)
 expect(prior.scope).toBe('all')
 await expect(label).toHaveText(result)
 await button(page,'학습 나가기').click()
 await button(page,'저장하고 나가기').click()
 await button(page,'설정').click()
 await page.getByLabel('표시 이름').fill('이전 버전에서 저장')
 await button(page,'이름 저장').click()
 await sync()
 await expect.poll(()=>JSON.stringify(s.documents)).toContain('이전 버전에서 저장')
 expect(attempts()).toEqual(previous)
 await swap()
 await expect(label).toHaveText(result)
 expect(attempts()).toEqual(previous)
})
test('T04 T05 restores mixed backups without exposing reserved meanings, URL sets, choices or counts',async({page})=>{
 const s=await install(page)
 await enter(page)
 const backup=initialProfile()
 backup.prefs.config={...backup.prefs.config,grade:6,access:'preview'}
 backup.prefs.assessed=5
 const hidden='시험용 비공개 뜻'
 const current='base-apple'
 backup.meta[current]={...emptyMeta(),saved:true,sense:hidden,memo:'나중에 다시 볼 메모',updated:Date.now()}
 const mixed=begin('시험용 비공개 세트',[{item:current,id:'mixed',sense:hidden,type:'meaning',retry:0,gap:0,words:[],choices:[]}])
 const old=begin('시험용 비공개 보기',[{item:current,id:'reserved',type:'choice',retry:0,gap:0,words:[],choices:['사과',hidden,'아래','위']}])
 backup.sessions={[mixed.id]:mixed,[old.id]:old}
 await button(page,'설정').click()
 await page.getByLabel('백업 파일').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))})
 await page.getByText('백업의 설정도 가져오기').click()
 await button(page,'계정에 합치기').click()
 await expect(button(page,'학습 시작하기')).toBeVisible()
 await expect(page.getByText('이어서 학습하기')).toHaveCount(0)
 for(const id of [mixed.id,old.id]){
  await page.evaluate(id=>{location.hash='study/'+id},id)
  await expect(page.getByText('학습 기록을 찾지 못했어요')).toBeVisible()
  await expect(page.getByText(hidden)).toHaveCount(0)
 }
 await button(page,'홈으로').click()
 await page.getByRole('link',{name:'단어장'}).click()
 await expect(page.locator('.saved-total')).toHaveText('저장한 표현 0개')
 await expect(page.getByText('첫 표현을 저장해 보세요')).toBeVisible()
 await page.getByText('전체 자료',{exact:true}).first().click()
 await page.getByLabel('단어장 검색').fill('apple')
 await expect(page.locator('.entry-main').first()).toBeVisible()
 await expect(page.getByText(hidden)).toHaveCount(0)
 await page.getByLabel('단어장 검색').fill(hidden)
 await expect(page.locator('.entry-main')).toHaveCount(0)
 await button(page,'설정').click()
 await button(page,'지금 동기화').click()
 await expect.poll(()=>JSON.stringify(s.documents)).toContain('나중에 다시 볼 메모')
 await expect.poll(()=>JSON.stringify(s.documents)).toContain('시험용 비공개 보기')
})
test('T04 T08 refuses a backward offline clock and does not expose a signed-out profile to a different user', {tag:'@phone-offline'},async({page})=>{
 const s=await install(page)
 await enter(page)
 await ready(page)
 const since=await packageTime(page)
 await button(page,'학습 시작하기').click()
 await expect(page.locator('.choices button')).toHaveCount(4)
 await page.evaluate(()=>globalThis.daylingAccess!.flush?.())
 await offline(page,s)
 await page.evaluate(t=>{Date.now=()=>t;window.dispatchEvent(new Event('offline'))},since-60000)
 await expect(page.getByRole('alert')).toContainText('인터넷에 연결해 이용 권한')
 await button(page,'로그아웃하고 다시 인증').click()
 await expect(button(page,'인증번호 받기')).toBeVisible()
 await offline(page,s,false)
 const other=await page.context().newPage()
 const second={...person,id:randomUUID(),email:'second@example.invalid'}
 await install(other,state(),second)
 await enter(other,second.email)
 await expect(button(other,'학습 시작하기')).toBeVisible()
 await expect(button(other,'이어서 학습하기')).toHaveCount(0)
 await expect(other.getByText(person.email,{exact:true})).toHaveCount(0)
 await other.close()
})
