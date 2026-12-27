import type {Prefs} from './domain/model'
import {closingOutput,releaseBuffer,startBuffer} from './media/buffer'
import {appleMobile,findClip,hasMedia,playClip,SpeechInterrupted,usesMedia} from './media/clips'
export {SpeechInterrupted}

let stopCurrent:(()=>void)|undefined
let playback=0
let releasePlayback:(()=>void)|undefined
let playlist:symbol|undefined

// Ask the browser to route spoken lessons like media. This never changes
// device volume. Browsers without Audio Session still use their normal TTS.
function speechOutput(){
 try{
  const session=(window.navigator as Navigator & {audioSession?:{type:string}})?.audioSession
  if(!session)return
  const previous=session.type
  if(previous!=='auto'&&previous!=='ambient')return
  session.type='playback'
  return ()=>{
   try{
    if(session.type==='playback')session.type=previous
   }catch{/* The frame may no longer have access to the session. */}
  }
 }catch{/* The browser can expose a read-only or restricted session. */}
}
function restoreOutput(){
 playlist=undefined
 releaseBuffer()
 const release=releasePlayback
 releasePlayback=undefined
 release?.()
}
function stopTrack(){
 playback++
 const stop=stopCurrent
 stopCurrent=undefined
 stop?.()
 window.speechSynthesis?.cancel()
}
export function silence(){
 try{stopTrack()}finally{restoreOutput()}
}

// A microphone gesture should not cancel an idle iOS speech service. Keep
// the first start synchronous when there is no playback to drain.
export function prepareRecognition(retry=false){
 if(!appleMobile()){silence();return}
 const synth=window.speechSynthesis
 if(stopCurrent||releasePlayback||playlist||synth?.speaking||synth?.pending)silence()
 const token=playback
 const closing=waitForOutput(token)
 if(!retry)return closing
 if(closing)return closing.then(done=>done&&token===playback&&resetSpeechRoute(token))
 return resetSpeechRoute(token)
}

// WebKit 321436: another recognizer may start without receiving audio.
// On an explicit retry only, finish a short, local synthesis session
// before creating a new single-shot recognizer. No exercise text, remote
// voice or mic is used for this step. A missing voice is not an error.
function resetSpeechRoute(token:number){
 const synth=window.speechSynthesis
 if(!synth||!window.SpeechSynthesisUtterance)return true
 let u:SpeechSynthesisUtterance
 try{
  const local=preferredVoice(voices(),'',false)
  if(!local)return true
  u=new SpeechSynthesisUtterance('Ready.')
  if(!('volume' in u))return true
  u.voice=local
  u.lang='en-US'
  u.volume=0
  u.rate=1.8
  if(u.volume!==0)return true
 }catch{return true}
 return new Promise<boolean>(resolve=>{
  let done=false
  const deadline=setTimeout(()=>{
   if(done)return
   finish(false)
   if(token===playback)synth.cancel()
  },2500)
  function finish(ok:boolean){
   if(done)return
   done=true
   clearTimeout(deadline)
   u.onend=u.onerror=null
   if(token===playback)stopCurrent=undefined
   resolve(ok&&token===playback)
  }
  stopCurrent=()=>finish(false)
  u.onend=()=>finish(true)
  u.onerror=e=>finish(e.error!=='interrupted'&&e.error!=='canceled')
  try{
   if(synth.paused)synth.resume()
   synth.speak(u)
  }catch{finish(true)}
 })
}
function waitForOutput(token:number){
 const wait=closingOutput()
 if(!wait)return
 return new Promise<boolean>(resolve=>{
  const limit=setTimeout(()=>resolve(false),1800)
  void wait.then(ok=>{clearTimeout(limit);resolve(ok&&token===playback)})
 })
}

// A single tap starts the entire playlist. Reopening Web Audio at each
// language change can require another user gesture on iOS. This handle
// expires on pause, recorder startup, navigation or account changes.
export function startPlaylist(prefs:Prefs){
 if(!usesMedia(prefs.voice)||!appleMobile())return
 silence()
 playlist=Symbol()
 releasePlayback=speechOutput()
 if(prefs.audioRate===1)startBuffer()
 return playlist
}
export function skipTrack(handle?:symbol){
 if(!handle)silence()
 else if(handle===playlist)stopTrack()
}
export function endPlaylist(handle?:symbol){
 if(handle&&handle===playlist)silence()
}
type SpeechOptions={
 playlist?:symbol
 ipa?:string
 speed?:number
 ko?:boolean
 once?:boolean
 chunks?:string[]
 boundary?:(pos:number,length:number)=>void
 elapsed?:(ms:number)=>void
}
export function voices(ko=false){
 return (window.speechSynthesis?.getVoices()??[]).filter(v=>(ko?/^ko[-_]KR/i:/^en[-_]US/i).test(v.lang))
}

export function preferredVoice(list:SpeechSynthesisVoice[],saved:string,online=true){
 const available=online?list:list.filter(v=>v.localService)
 return available.find(v=>saved&&v.voiceURI===saved)??available.find(v=>v.localService)??available[0]
}

// Keep long utterances short enough to interrupt. Offsets refer to the original text.
export function speechParts(text:string,chunks?:string[]){
 const pieces:Array<{start:number,text:string}>=[]
 const blocks=chunks?.length&&chunks.join(' ')===text?chunks:[text]
 let start=0
 for(const block of blocks){
   let offset=0
   while(offset<block.length){
     const rest=block.slice(offset)
     let end=rest.length
     if(end>155){
       const draft=rest.slice(0,150)
       const phrase=Math.max(...['. ','! ','? ',', ','; '].map(sep=>draft.lastIndexOf(sep)))
       const space=draft.lastIndexOf(' ')
       end=phrase>55?phrase+1:space>0?space:150
     }
     const part=rest.slice(0,end).trim()
     if(part)pieces.push({start:start+offset+rest.indexOf(part),text:part})
     offset+=end
   }
   start+=block.length+1
 }
 return pieces
}
// A saved long sentence can have exact, human-reviewed phrase boundaries.
// Play the matching files in their original order so the highlight is based
// on what is playing, even when the device provides no word timing.
async function playCourseLine(text:string,index:number,opts:SpeechOptions,prefs:Prefs,signal:AbortSignal){
 const repeats=opts.once?1:prefs.repeats
 const common={signal,rate:prefs.audioRate*(opts.speed??1),elapsed:opts.elapsed}
 const parts=opts.chunks
 if(!opts.ko&&opts.boundary&&parts&&parts.length>1&&parts.join(' ')===text&&window.navigator.onLine!==false){
  const tracks=parts.map(part=>findClip(part))
  if(tracks.every((id):id is number=>id!==undefined)){
   let heard=false
   for(let r=0;r<repeats;r++){
    let start=0
    for(const [n,id] of tracks.entries()){
     const length=parts[n].length
     const offset=start
     const done=await playClip(id,{...common,repeats:1,length,boundary:()=>opts.boundary?.(offset,length)})
     if(signal.aborted||done===false)return false
     // Do not start the whole sentence again after the listener has
     // already heard part of it. A manual retry starts at the beginning.
     if(!done){
      if(heard)throw new SpeechInterrupted()
      return
     }
     heard=true
     start+=length+1
    }
   }
   return true
  }
 }
 return playClip(index,{...common,repeats,length:text.length,boundary:opts.boundary})
}
export async function say(text:string,prefs:Prefs,opts:SpeechOptions={}){
 if(opts.playlist&&opts.playlist!==playlist)return false
 skipTrack(opts.playlist)
 if(!text.trim())throw new Error('음성을 지원하지 않는 환경이에요.')
 window.dispatchEvent?.(new Event('dayling-playback'))
 // A pending microphone cue can be cancelled synchronously by a listener.
 // Its cleanup belongs to the previous track, not the one about to start.
 const token=playback
 if(!opts.playlist)releasePlayback=speechOutput()
 try{
  if(usesMedia(prefs.voice)){
   const index=findClip(text,opts.ko,opts.ipa)
   if(index!==undefined){
    const controller=new AbortController()
    stopCurrent=()=>controller.abort()
    try{
     const done=await playCourseLine(text,index,opts,prefs,controller.signal)
     if(token!==playback)return false
     if(done!==undefined)return done
    }finally{
     if(token===playback)stopCurrent=undefined
    }
   }
  }
  const synth=window.speechSynthesis
  if(!synth||!window.SpeechSynthesisUtterance)throw new Error('음성을 지원하지 않는 환경이에요.')
  const available=voices(opts.ko)
  const offline=typeof navigator!=='undefined'&&navigator.onLine===false
  const voice=preferredVoice(available,opts.ko?'':prefs.voice,!offline)
  if(!voice&&synth.getVoices().length)throw new Error('해당 언어 음성이 없어요.')
  const pieces=speechParts(text,opts.chunks)
  return await readPieces(token,synth,pieces,prefs,opts,voice)
 }finally{
  // Cancelling a previous utterance may settle it during the next one.
  if(token===playback&&!opts.playlist)restoreOutput()
 }
}
// This is part of an explicit mic request. say() dispatches a study
// playback event which would cancel the very request that owns this cue.
export async function recognitionCue(){
 silence()
 const token=playback
 const clip=appleMobile()&&hasMedia()?findClip('ready'):undefined
 if(clip!==undefined){
  const controller=new AbortController()
  stopCurrent=()=>controller.abort()
  releasePlayback=speechOutput()
  let done:boolean|undefined
  try{
   done=await playClip(clip,{signal:controller.signal,rate:1,repeats:1,length:5})
  }finally{
   if(token===playback){stopCurrent=undefined;restoreOutput()}
  }
  if(token!==playback||done===false)return false
  const closing=waitForOutput(token)
  if((closing&&!await closing)||token!==playback)return false
  if(done)return resetSpeechRoute(token)
 }
 const synth=window.speechSynthesis
 if(!synth||!window.SpeechSynthesisUtterance)return false
 const local=preferredVoice(voices(),'',false)
 releasePlayback=speechOutput()
 try{
  return await readPieces(token,synth,[{start:0,text:'Ready.'}],{audioRate:1,repeats:1},{},local)
 }finally{
  if(token===playback)restoreOutput()
 }
}

async function readPieces(token:number,synth:SpeechSynthesis,pieces:ReturnType<typeof speechParts>,prefs:Pick<Prefs,'audioRate'|'repeats'>,opts:SpeechOptions,voice?:SpeechSynthesisVoice){
 for(let i=0;i<(opts.once?1:prefs.repeats);i++){
  for(const piece of pieces){
   if(token!==playback)return false
   const u=new SpeechSynthesisUtterance(piece.text)
   u.lang=opts.ko?'ko-KR':'en-US'
   if(voice)u.voice=voice
   u.rate=prefs.audioRate*(opts.speed??1)
   await new Promise<void>((resolve,reject)=>{
    let settled=false
    const scheduled=performance.now()
    let audible:number|undefined
    let started=false
    let paused=false
    let pauseTimer:ReturnType<typeof setTimeout>|undefined
    let checkTimer:ReturnType<typeof setTimeout>|undefined
    const page=typeof document==='undefined'?undefined:document
    let lastHidden=page?.hidden?scheduled:undefined
    const limit=Math.max(7000,piece.text.length*420/u.rate+2000)
    let timeout=setTimeout(()=>fail(false),Math.min(6500,limit))
    function report(end=performance.now()){
      if(audible===undefined)return
      const duration=end-audible
      audible=undefined
      if(duration>0&&duration<=limit)opts.elapsed?.(duration)
    }
    function playing(){
      if(settled)return
      clearTimeout(pauseTimer)
      paused=false
      if(!started){
        clearTimeout(timeout)
        timeout=setTimeout(()=>fail(true),limit)
      }
      if(page?.hidden)lastHidden=performance.now()
      if(audible!==undefined)return
      audible=performance.now()
      started=true
      opts.boundary?.(piece.start,piece.text.length)
    }
    function finish(error?:Error,e?:SpeechSynthesisEvent){
     if(settled)return
     settled=true
     clearTimeout(timeout)
     clearTimeout(pauseTimer)
     clearTimeout(checkTimer)
     page?.removeEventListener('visibilitychange',visibility)
     page?.removeEventListener('freeze',interrupt)
     window.removeEventListener?.('pagehide',interrupt)
     stopCurrent=undefined
     if(!started&&e?.elapsedTime&&e.elapsedTime>0){
       opts.elapsed?.(Math.min(e.elapsedTime*1000,performance.now()-scheduled,limit))
     }
     // If a suspended browser lost the engine, discard unconfirmed time after hiding.
     report(error?lastHidden:undefined)
     if(error)reject(error)
     else resolve()
    }
    function fail(interrupted:boolean){
     if(settled)return
     finish(interrupted?new SpeechInterrupted():new Error('음성을 재생할 수 없어요.'))
     synth.cancel()
    }
    function interrupt(){fail(true)}
    function visibility(){
     clearTimeout(checkTimer)
     if(page?.hidden){lastHidden=performance.now();return}
     // Give any queued end/resume event a chance before detecting silent suspension.
     checkTimer=setTimeout(()=>{
       if(settled||page?.hidden)return
       if(paused||synth.paused||started&&synth.speaking===false&&synth.pending===false)interrupt()
       else lastHidden=undefined
     },250)
    }
    page?.addEventListener('visibilitychange',visibility)
    page?.addEventListener('freeze',interrupt)
    window.addEventListener?.('pagehide',interrupt)
    stopCurrent=()=>finish()
    u.onstart=playing
    u.onresume=playing
    u.onpause=()=>{
     if(settled)return
     report()
     paused=true
     clearTimeout(pauseTimer)
     pauseTimer=setTimeout(interrupt,750)
    }
    u.onend=e=>{
     if(settled)return
     if(paused||synth.paused){interrupt();return}
     if(!started&&!(e?.elapsedTime>0)){fail(false);return}
     finish(undefined,e)
    }
    u.onerror=e=>fail(e?.error==='interrupted'||e?.error==='canceled'||started)
    u.onboundary=e=>{
      if(settled)return
      playing()
      if(e.name==='sentence')return
      const n=e.charIndex
      if(n<0||n>=piece.text.length)return
      const length=e.charLength||piece.text.slice(n).split(/\s/)[0].length
      if(length>0)opts.boundary?.(piece.start+n,Math.min(length,piece.text.length-n))
    }
    try{
      if(synth.paused)synth.resume()
      synth.speak(u)
    }catch{fail(false)}
   })
  }
 }
 return token===playback
}
