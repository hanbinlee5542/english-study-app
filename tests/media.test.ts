import {afterEach,expect,it,vi} from 'vitest'
import {findClip,forgetClips,mediaVoice,registerClips,usesMedia} from '../src/media/clips'
import {courseLines,mediaKey,readingMediaKeys,sampleLine,usageReading,withSpellingReadings} from '../src/media/lines'
import {initialProfile,type Item} from '../src/domain/model'
import {say,silence,startPlaylist,endPlaylist,skipTrack,recognitionCue,prepareRecognition} from '../src/voice'

const {prefs}=initialProfile()
const voice={...prefs,voice:mediaVoice}
const line='I love apples.'
const english:Item={id:'e',level:3,en:line,ko:'저는 사과를 좋아해요.',grade:0,topic:'음식',example:'We eat apples.'}
const index=()=>courseLines({items:[english],scenes:{},grammar:[],notes:[]})
const file=()=>new Blob(['spoken'],{type:'audio/mpeg'})
class Media {
 static last:Media
 constructor(){Media.last=this}
 src=''
 paused=true
 ended=false
 currentTime=0
 playbackRate=1
 duration=1.5
 onended?:()=>void
 onplaying?:()=>void
 onpause?:()=>void
 onerror?:()=>void
 error?:{code:number}
 async play(){
  this.ended=false;this.paused=false;this.currentTime=0
  this.onplaying?.()
 }
 pause(){this.paused=true}
 removeAttribute(){this.src=''}
 complete(){
  this.currentTime=this.duration
  this.ended=true
  this.onended?.()
 }
}
function setup(){
 vi.useFakeTimers()
 const spoken:string[]=[]
 const audioSession={type:'auto'}
 const ctor=class{constructor(public text:string){}}
 const speechSynthesis={
  getVoices:()=>[{lang:'en-US',voiceURI:'device',localService:true}],
  cancel:vi.fn(),
  speak:(u:SpeechSynthesisUtterance)=>{
   spoken.push(u.text)
   u.onstart?.({} as SpeechSynthesisEvent)
   u.onend?.({} as SpeechSynthesisEvent)
  }
 }
 vi.stubGlobal('window',Object.assign(new EventTarget(),{
  navigator:{userAgent:'iPhone',onLine:true,audioSession,userActivation:{isActive:false}},
  SpeechSynthesisUtterance:ctor,speechSynthesis
 }))
 vi.stubGlobal('SpeechSynthesisUtterance',ctor)
 vi.stubGlobal('document',new EventTarget())
 vi.stubGlobal('Audio',Media)
 const read=vi.fn(async(_index:number,_signal:AbortSignal):Promise<Blob|undefined>=>file())
 registerClips(index,index().size,read)
 return {read,spoken,audioSession}
}
afterEach(()=>{
 if(typeof window!=='undefined')silence()
 forgetClips()
 vi.useRealTimers()
 vi.unstubAllGlobals()
})
it('V01 keeps a stable public-course map, distinct languages, and no lookup for user text',async()=>{
 const {read,spoken}=setup()
 expect(findClip(sampleLine)).toBe(0)
 expect(findClip(line)).toBe(1)
 expect(findClip(english.ko,true)).toBeDefined()
 expect(findClip(english.ko,false)).toBeUndefined()
 expect(mediaKey("I'm happy.")).toBe(mediaKey(" I’m   happy. "))
 expect(usesMedia('')).toBe(true)
 expect(usesMedia('device')).toBe(false)
 await say('My private note.',prefs)
 await say(line,{...prefs,voice:'device'})
 expect(read).not.toHaveBeenCalled()
 expect(spoken).toEqual(['My private note.',line])
})
it('V01 V02 V04 plays the same media track twice, preserves speed, then releases each object URL',async()=>{
 const {read,spoken,audioSession}=setup()
 const elapsed=vi.fn(),boundary=vi.fn()
 const playing=say(line,{...voice,repeats:2},{speed:.65,elapsed,boundary})
 await vi.advanceTimersByTimeAsync(0)
 const audio=Media.last
 expect(audioSession.type).toBe('playback')
 expect(audio.playbackRate).toBeCloseTo(.65)
 for(let n=0;n<2;n++){
  await vi.advanceTimersByTimeAsync(2400)
  audio.complete()
  await vi.advanceTimersByTimeAsync(0)
 }
 expect(await playing).toBe(true)
 expect(boundary).toHaveBeenCalledTimes(2)
 expect(elapsed).toHaveBeenCalledTimes(2)
 expect(elapsed.mock.calls[0][0]).toBeCloseTo(1500/.65)
 expect(read).toHaveBeenCalledTimes(1)
 expect(spoken).toEqual([])
 expect(audio.src).toBe('')
 expect(audioSession.type).toBe('auto')
 expect(vi.getTimerCount()).toBe(0)
})
it('V02 V04 highlights exact phrases in order and repeats the whole line on media',async()=>{
 const {read,spoken,audioSession}=setup()
 const tracks=new Map([[mediaKey(line),0],[mediaKey('I love'),1],[mediaKey('apples.'),2]])
 registerClips(()=>tracks,3,read)
 const boundary=vi.fn(),elapsed=vi.fn()
 const task=say(line,{...voice,repeats:2},{chunks:['I love','apples.'],boundary,elapsed})
 for(let i=0;i<4;i++){
  await vi.advanceTimersByTimeAsync(1500)
  expect(audioSession.type).toBe('playback')
  Media.last.complete()
 }
 expect(await task).toBe(true)
 expect(boundary.mock.calls).toEqual([[0,6],[7,7],[0,6],[7,7]])
 expect(read.mock.calls.map(call=>call[0])).toEqual([1,2])
 expect(elapsed).toHaveBeenCalledTimes(4)
 expect(audioSession.type).toBe('auto')
 expect(spoken).toEqual([])
})
it('V02 V06 never replays an earlier phrase on a late media failure and never sends personal chunks',async()=>{
 const {read,spoken}=setup()
 const tracks=new Map([[mediaKey(line),0],[mediaKey('I love'),1],[mediaKey('apples.'),2]])
 registerClips(()=>tracks,3,read)
 const chunks=['I love','apples.'],boundary=vi.fn()
 read.mockResolvedValueOnce(file()).mockResolvedValueOnce(undefined)
 const failed=expect(say(line,voice,{chunks,boundary})).rejects.toThrow('중단')
 await vi.advanceTimersByTimeAsync(1500)
 Media.last.complete()
 await failed
 expect(boundary.mock.calls).toEqual([[0,6]])
 expect(spoken).toEqual([])
 await say('I love this city.',voice,{chunks:['I love','this city.'],boundary})
 expect(spoken).toEqual(['I love','this city.'])
 expect(read.mock.calls.map(call=>call[0])).toEqual([1,2])
})
it('V02 uses the complete recording when the caller cannot supply a full matching phrase list',async()=>{
 const {read}=setup()
 const boundary=vi.fn()
 const task=say(line,voice,{chunks:['I love','apples.'],boundary})
 await vi.advanceTimersByTimeAsync(1500)
 Media.last.complete()
 expect(await task).toBe(true)
 expect(read.mock.calls.map(call=>call[0])).toEqual([1])
 expect(boundary.mock.calls).toEqual([[0,line.length]])
})
it('V03 V06 never treats a loading cue or empty end as a completed listen',async()=>{
 setup()
 Object.assign(window.navigator,{userActivation:{isActive:true}})
 const elapsed=vi.fn()
 const playing=expect(say(line,voice,{elapsed})).rejects.toThrow('음성을 재생할 수 없어요')
 await vi.advanceTimersByTimeAsync(0)
 Media.last.ended=true
 Media.last.onended?.()
 await playing
 expect(elapsed).not.toHaveBeenCalled()
})
it('V06 aborts an in-flight clip when the learner records, ignoring a late response',async()=>{
 const {read,spoken,audioSession}=setup()
 let complete:(clip:Blob)=>void=()=>{}
 read.mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve}))
 const boundary=vi.fn()
 const playing=say(line,voice,{boundary})
 silence()
 expect(read.mock.calls[0][1].aborted).toBe(true)
 expect(audioSession.type).toBe('auto')
 complete(file())
 expect(await playing).toBe(false)
 expect(boundary).not.toHaveBeenCalled()
 expect(spoken).toHaveLength(0)
 expect(vi.getTimerCount()).toBe(0)
})
it('V01 V06 recovers from unavailable media without replaying an interrupted track',async()=>{
 const {read,spoken}=setup()
 read.mockResolvedValueOnce(undefined)
 expect(await say(line,voice)).toBe(true)
 const playing=say(line,voice)
 await vi.advanceTimersByTimeAsync(0)
 const rejected=expect(playing).rejects.toThrow('중단')
 Media.last.error={code:3}
 Media.last.onerror?.()
 await rejected
 expect(spoken).toEqual([line])
})
it('V06 stops waiting for a session refresh on cancellation, expiry and timeout',async()=>{
 const {read,spoken,audioSession}=setup()
 read.mockImplementation(()=>new Promise(()=>{}))
 const first=say(line,voice)
 silence()
 expect(await first).toBe(false)
 expect(read.mock.calls[0][1].aborted).toBe(true)
 const second=say(line,voice)
 forgetClips()
 expect(await second).toBe(false)
 expect(read.mock.calls[1][1].aborted).toBe(true)
 expect(spoken).toEqual([])
 const last=say(line,voice)
 await vi.advanceTimersByTimeAsync(4801)
 expect(await last).toBe(true)
 expect(read.mock.calls[2][1].aborted).toBe(true)
 expect(spoken).toEqual([line])
 expect(audioSession.type).toBe('auto')
 expect(vi.getTimerCount()).toBe(0)
})
it('V06 rejects even a recent clip when its session has expired',async()=>{
 const {read,spoken}=setup()
 let valid=true
 registerClips(index,index().size,read,()=>valid)
 const playing=say(line,voice)
 await vi.advanceTimersByTimeAsync(0)
 Media.last.complete()
 expect(await playing).toBe(true)
 valid=false
 expect(await say(line,voice)).toBe(false)
 expect(read).toHaveBeenCalledTimes(1)
 expect(spoken).toEqual([])
})
it('V01 selects a distinct clip by sense and a reviewed contextual pronunciation for past read',async()=>{
 const {read,spoken}=setup()
 const sense={grade:1,topic:'일상',topics:['일상'],meanings:[],ko:'닫다',pos:'동사',ipa:'kloʊz'}
 const word:Item={id:'base-close',level:1,en:'close',...sense,senses:[sense,{...sense,ko:'가까운',pos:'형용사',ipa:'kloʊs'}]}
 const text:Item={...english,en:'I read it yesterday.'}
 const ipa=usageReading('읽었다 · /rɛd/')
 expect(ipa).toBe('rɛd')
 expect(usageReading('듣기/말하기')).toBeUndefined()
 const lines=()=>courseLines({items:[word,text],grammar:[],notes:[],scenes:{}},[mediaKey('read',false,ipa)])
 registerClips(lines,lines().size,read)
 const ids=[findClip('close',false,sense.ipa),findClip('Close',false,'kloʊs'),findClip('read',false,ipa),findClip('read')]
 expect(ids).not.toContain(undefined)
 expect(new Set(ids).size).toBe(4)
 expect(findClip('close',false,'unknown')).toBe(findClip('close'))
 for(const reading of [sense.ipa,'kloʊs']){
  const pending=say('close',prefs,{ipa:reading})
  await vi.advanceTimersByTimeAsync(0)
  Media.last.complete()
  expect(await pending).toBe(true)
 }
 expect(read.mock.calls.map(([id])=>id)).toEqual(ids.slice(0,2))
 expect(spoken).toEqual([])
})
it('reuses the reviewed headword for same-IPA spelling variants without changing pack numbers',async()=>{
 const {read,spoken}=setup()
 const entry=(en:string,other:string,ipa:string,alternate=ipa):Item=>{
  const sense={en,grade:1,topic:'일상',topics:['일상'],meanings:[],ko:'기본',pos:'명사',ipa}
  return {id:'base-'+en,level:1,...sense,senses:[sense,{...sense,en:other,ko:'별도',ipa:alternate}]}
 }
 const items=[entry('March','march','mɑɹtʃ'),entry('pin','PIN','pɪn')]
 const packed=courseLines({items,grammar:[],scenes:{},notes:[]})
 const lookup=withSpellingReadings(new Map(packed),items)
 registerClips(()=>lookup,packed.size,read)
 for(const item of items){
  const sense=item.senses![1],word=sense.en!,index=packed.get(mediaKey(item.en))
  expect(packed.has(mediaKey(word))).toBe(false)
  expect(findClip(word)).toBeUndefined()
  expect(findClip(word,true,sense.ipa)).toBeUndefined()
  expect(findClip(word,false,'other')).toBeUndefined()
  expect(findClip(word,false,sense.ipa)).toBe(index)
  const pending=say(word,voice,{ipa:sense.ipa,speed:.65})
  await vi.advanceTimersByTimeAsync(0)
  Media.last.complete()
  expect(await pending).toBe(true)
  expect(read.mock.calls.at(-1)?.[0]).toBe(index)
 }
 expect(spoken).toEqual([])
 expect([...packed].every(([key,index])=>lookup.get(key)===index)).toBe(true)
 const other=entry('us','US','ʌs','juɛs')
 expect([...withSpellingReadings(new Map([['en:us',0]]),[other])]).toEqual([['en:us',0]])
 const protectedKey=mediaKey('PIN',false,'pɪn')
 const preferred=withSpellingReadings(new Map([['en:pin',0],[protectedKey,1]]),items)
 expect(preferred.get(protectedKey)).toBe(1)
 expect(withSpellingReadings(new Map([['en:pin',0]]),[{...items[1],id:'user-pin'}]).size).toBe(1)
})

it('V01 keeps multiword grammar cues on the same iPhone media path after the link index is consumed',async()=>{
 const {read,spoken}=setup()
 const cue='had already left'
 const extra=[...readingMediaKeys([['example',[
  [0,cue,null,'과거완료',null],
  [0,'had   already left',null,'과거완료',null],
  [0,'read',null,null,'읽었다 · /rɛd/'],
  [0,'already',null,null,'이미']
 ]]])]
 expect(extra).toEqual([mediaKey(cue),mediaKey('read',false,'rɛd')])
 const lines=()=>courseLines({items:[english],scenes:{},grammar:[],notes:[]},extra)
 registerClips(lines,lines().size,read)
 const pending=say(cue,prefs)
 await vi.advanceTimersByTimeAsync(0)
 Media.last.complete()
 expect(await pending).toBe(true)
 expect(read.mock.calls.map(([n])=>n)).toEqual([index().size])
 expect(spoken).toEqual([])
})

function webAudio(){
 const contexts:Context[]=[]
 const sources:Source[]=[]
 class Source{
  onended:(()=>void)|null=null
  stop=vi.fn()
  connect=vi.fn()
  disconnect=vi.fn()
  start=vi.fn()
  buffer?:AudioBuffer
 }
 class Context extends EventTarget{
  constructor(){super();contexts.push(this)}
  state='suspended'
  currentTime=0
  destination={}
  resume=vi.fn(async()=>{this.state='running'})
  decodeAudioData=vi.fn(async()=>({duration:1.25}))
  close=vi.fn(async()=>{this.state='closed'})
  createBufferSource(){
   const source=new Source()
   sources.push(source)
   return source
  }
 }
 vi.stubGlobal('AudioContext',Context)
 return {contexts,sources}
}
it('V06 iPhone uses the ready word exactly once and waits for the playback context to close',async()=>{
 const {read,spoken,audioSession}=setup()
 const {contexts,sources}=webAudio()
 registerClips(()=>new Map([['en:ready',42]]),43,read)
 const played=vi.fn()
 window.addEventListener('dayling-playback',played)
 const done=vi.fn()
 const requested=recognitionCue().then(done)
 await vi.advanceTimersByTimeAsync(0)
 expect(read.mock.calls.map(([n])=>n)).toEqual([42])
 expect(audioSession.type).toBe('playback')
 expect(sources[0].start).toHaveBeenCalledOnce()
 let shutDown!:()=>void
 contexts[0].close.mockImplementationOnce(()=>new Promise<void>(resolve=>{shutDown=resolve}))
 contexts[0].currentTime=1.25
 sources[0].onended?.()
 await vi.advanceTimersByTimeAsync(200)
 expect(audioSession.type).toBe('auto')
 expect(done).not.toHaveBeenCalled()
 shutDown()
 await requested
 expect(done).toHaveBeenCalledWith(true)
 expect(played).not.toHaveBeenCalled()
 expect(spoken).toEqual([])
 expect(vi.getTimerCount()).toBe(0)
})
it('V06 iPhone does not start capture on a cancelled or inaccessible Ready, even with delayed audio callbacks',async()=>{
 const {read,spoken,audioSession}=setup()
 const {contexts,sources}=webAudio()
 let allowed=true
 registerClips(()=>new Map([['en:ready',5]]),6,read,()=>allowed)
 const first=recognitionCue()
 await vi.advanceTimersByTimeAsync(0)
 const late=sources[0].onended
 silence()
 late?.()
 await expect(first).resolves.toBe(false)
 expect(contexts[0].close).toHaveBeenCalledOnce()
 allowed=false
 await expect(recognitionCue()).resolves.toBe(false)
 expect(read).toHaveBeenCalledOnce()
 expect(audioSession.type).toBe('auto')
 expect(spoken).toEqual([])
 expect(vi.getTimerCount()).toBe(0)
})
it('V06 iPhone times out a stuck speaker release and rejects late readiness after another track starts',async()=>{
 const {read}=setup()
 const {contexts,sources}=webAudio()
 registerClips(()=>new Map([['en:ready',0]]),1,read)
 const cue=recognitionCue()
 await vi.advanceTimersByTimeAsync(0)
 let close!:()=>void
 contexts[0].close.mockImplementationOnce(()=>new Promise<void>(resolve=>{close=resolve}))
 contexts[0].currentTime=1.25
 sources[0].onended?.()
 await vi.advanceTimersByTimeAsync(1900)
 expect(await cue).toBe(false)
 const pending=prepareRecognition()
 expect(pending).toBeInstanceOf(Promise)
 silence()
 close()
 expect(await pending).toBe(false)
 expect(vi.getTimerCount()).toBe(0)
})
it('V06 only uses the local fixed Ready fallback if the requested Apple clip never became available',async()=>{
 const {read,spoken,audioSession}=setup()
 registerClips(()=>new Map([['en:ready',7]]),8,read)
 read.mockResolvedValueOnce(undefined)
 expect(await recognitionCue()).toBe(true)
 expect(spoken).toEqual(['Ready.'])
 expect(read.mock.calls[0][0]).toBe(7)
 expect(audioSession.type).toBe('auto')
 expect(vi.getTimerCount()).toBe(0)
})
it('V02 V04 starts the playback session on the iPhone tap and keeps it for English → Korean → English',async()=>{
 const {read,spoken,audioSession}=setup()
 const {contexts,sources}=webAudio()
 const elapsed=vi.fn()
 const playlist=startPlaylist(prefs)
 expect(playlist).toBeDefined()
 expect(contexts[0].resume).toHaveBeenCalledOnce()
 expect(read).not.toHaveBeenCalled()
 for(const ko of [false,true,false]){
  const playing=say(ko?english.ko:line,prefs,{ko,playlist,elapsed})
  await vi.advanceTimersByTimeAsync(0)
  expect(contexts).toHaveLength(1)
  expect(audioSession.type).toBe('playback')
  const source=sources.at(-1)!
  expect(source.start).toHaveBeenCalledOnce()
  contexts[0].currentTime+=1.25
  source.onended?.()
  expect(await playing).toBe(true)
  expect(source.disconnect).toHaveBeenCalledOnce()
 }
 expect(elapsed.mock.calls).toEqual([[1250],[1250],[1250]])
 expect(read).toHaveBeenCalledTimes(2)
 expect(spoken).toEqual([])
 expect(contexts[0].close).not.toHaveBeenCalled()
 endPlaylist(playlist)
 expect(contexts[0].close).toHaveBeenCalledOnce()
 expect(audioSession.type).toBe('auto')
 expect(vi.getTimerCount()).toBe(0)
})
it('V06 skips within one playback session, then prevents an old playlist from taking over the microphone',async()=>{
 const {audioSession,read}=setup()
 const {contexts,sources}=webAudio()
 const playlist=startPlaylist(prefs)
 const first=say(line,prefs,{playlist})
 await vi.advanceTimersByTimeAsync(0)
 skipTrack(playlist)
 expect(await first).toBe(false)
 expect(sources[0].stop).toHaveBeenCalledOnce()
 expect(contexts[0].close).not.toHaveBeenCalled()
 const next=say(english.ko,prefs,{playlist,ko:true})
 await vi.advanceTimersByTimeAsync(0)
 silence()
 expect(await next).toBe(false)
 expect(contexts[0].close).toHaveBeenCalledOnce()
 audioSession.type='play-and-record'
 expect(await say(line,prefs,{playlist})).toBe(false)
 const fresh=startPlaylist(prefs)
 endPlaylist(playlist)
 expect(contexts).toHaveLength(1)
 expect(read).toHaveBeenCalledTimes(2)
 expect(audioSession.type).toBe('play-and-record')
 endPlaylist(fresh)
 expect(vi.getTimerCount()).toBe(0)
})
it('V06 does not count an interrupted iPhone media buffer as a completed listening exercise',async()=>{
 const {spoken,audioSession}=setup()
 const {contexts,sources}=webAudio()
 const elapsed=vi.fn()
 const listening=expect(say(line,prefs,{elapsed})).rejects.toThrow('중단')
 await vi.advanceTimersByTimeAsync(0)
 contexts[0].currentTime=.25
 contexts[0].state='interrupted'
 contexts[0].dispatchEvent(new Event('statechange'))
 await listening
 expect(sources[0].stop).toHaveBeenCalledOnce()
 expect(sources[0].disconnect).toHaveBeenCalledOnce()
 expect(elapsed).toHaveBeenCalledWith(250)
 expect(spoken).toEqual([])
 expect(audioSession.type).toBe('auto')
 expect(vi.getTimerCount()).toBe(0)
})
it('V01 substitutes the media voice on Apple when a synced selection does not exist here',async()=>{
 const {read,spoken}=setup()
 const saved={...prefs,voice:'desktop-only'}
 expect(usesMedia(saved.voice)).toBe(true)
 const playing=say(line,saved)
 await vi.advanceTimersByTimeAsync(0)
 Media.last.complete()
 expect(await playing).toBe(true)
 expect(read).toHaveBeenCalledOnce()
 expect(spoken).toEqual([])
 expect(saved.voice).toBe('desktop-only')
 expect(usesMedia('device')).toBe(false)
 Object.assign(window.navigator,{userAgent:'Linux; Android'})
 expect(usesMedia(saved.voice)).toBe(false)
 Object.assign(window.navigator,{userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5})
 expect(usesMedia(saved.voice)).toBe(true)
 Object.assign(window,{speechSynthesis:undefined})
 expect(usesMedia(saved.voice)).toBe(true)
})
