import {startBuffer,releaseBuffer,decodeTrack,playBuffer} from './buffer'
import {mediaKey} from './lines'

export const mediaVoice='dayling:course-media'
type Reader=(index:number,signal:AbortSignal)=>Promise<Blob|undefined>
type Library={lines:()=>Map<string,number>,count:number,read:Reader,canListen:()=>boolean}
let library:Library|undefined
let lookup:Map<string,number>|undefined
let player:HTMLAudioElement|undefined
const recent=new Map<number,Blob>()
let pending:AbortController|undefined

export function registerClips(lines:Library['lines'],count:number,read:Reader,canListen=()=>true){
 forgetClips()
 lookup=undefined
 library={lines,count,read,canListen}
}
export function forgetClips(){
 pending?.abort()
 pending=undefined
 releaseBuffer()
 recent.clear()
 player?.pause()
 player?.removeAttribute('src')
 player=undefined
}
if(typeof window!=='undefined'){
 window.addEventListener('dayling-pause',forgetClips)
 window.addEventListener('pagehide',forgetClips)
}
export function appleMobile(){
 const nav=window.navigator
 return !!nav&&(/iP(?:hone|ad|od)/.test(nav.userAgent)||nav.platform==='MacIntel'&&nav.maxTouchPoints>1)
}
export function hasMedia(){
 return !!library&&typeof Audio!=='undefined'&&typeof URL.createObjectURL==='function'
}
export function usesMedia(voice:string){
 if(!hasMedia())return false
 if(voice===mediaVoice)return true
 if(!appleMobile())return false
 if(!voice)return true
 // A synced selection may name a Windows or Android voice that is not
 // installed here. Preserve the preference for the other device.
 try{
  return !window.speechSynthesis?.getVoices().some(v=>v.voiceURI===voice&&/^en[-_]US/i.test(v.lang)&&
   (window.navigator.onLine!==false||v.localService))
 }catch{return true}
}

// Use the same HTML media element for a whole session. On a cold request,
// the user gesture starts a single 20 ms silent lead-in while an authenticated
// clip is fetched. It never loops, counts as listening, or unlocks grading.
function leadIn(audio:HTMLAudioElement){
 const bytes=new ArrayBuffer(44+320)
 const header=new DataView(bytes)
 const put=(index:number,text:string)=>[...text].forEach((c,n)=>header.setUint8(index+n,c.charCodeAt(0)))
 put(0,'RIFF');header.setUint32(4,bytes.byteLength-8,true);put(8,'WAVEfmt ')
 header.setUint32(16,16,true);header.setUint16(20,1,true);header.setUint16(22,1,true)
 header.setUint32(24,8000,true);header.setUint32(28,16000,true)
 header.setUint16(32,2,true);header.setUint16(34,16,true)
 put(36,'data');header.setUint32(40,320,true)
 const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}))
 try{
  audio.src=url
  void audio.play().catch(()=>{})
 }catch{/* The real play request handles automatic playback denial. */}
 return ()=>URL.revokeObjectURL(url)
}

export function findClip(text:string,ko=false,ipa?:string){
 if(!library)return
 lookup??=library.lines()
 const index=ipa&&!ko?lookup.get(mediaKey(text,false,ipa))??lookup.get(mediaKey(text)):lookup.get(mediaKey(text,ko))
 if(index!==undefined&&index<library.count)return index
}

type MediaOptions={
 signal:AbortSignal,rate:number,repeats:number,length:number
 boundary?:(start:number,length:number)=>void,elapsed?:(ms:number)=>void
}
export class SpeechInterrupted extends Error {
 constructor(){super('음성 재생이 중단됐어요.')}
}
class UnsupportedMedia extends Error{}
const unavailable=()=>new Error('음성을 재생할 수 없어요.')
function track(audio:HTMLAudioElement,url:string,options:MediaOptions){
 const {signal,rate,length,boundary,elapsed}=options
 return new Promise<boolean>((resolve,reject)=>{
  let finished=false,started=false
  let first=0,max=0
  let suspension:ReturnType<typeof setTimeout>|undefined
  const timeout=setTimeout(()=>fail(),6500)
  let watchdog:ReturnType<typeof setTimeout>|undefined
  function fail(reason?:unknown){
   const unsupported=audio.error?.code===4||reason instanceof DOMException&&reason.name==='NotSupportedError'
   finish(started?new SpeechInterrupted():unsupported?new UnsupportedMedia():unavailable())
  }
  function observe(){
   if(!started||finished||audio.src!==url)return
   if(Number.isFinite(audio.currentTime))max=Math.max(max,audio.currentTime)
  }
  function stop(){finish()}
  function interrupt(){finish(new SpeechInterrupted())}
  function finish(error?:Error,ended=false){
   if(finished)return
   observe()
   finished=true
   clearTimeout(timeout)
   clearTimeout(watchdog)
   clearTimeout(suspension)
   signal.removeEventListener('abort',stop)
   window.removeEventListener('pagehide',interrupt)
   document.removeEventListener('freeze',interrupt)
   audio.onplaying=audio.ontimeupdate=audio.onended=audio.onerror=audio.onpause=null
   audio.pause()
   if(started&&max>0){
    const duration=Math.min(max*1000/rate,performance.now()-first)
    if(duration>0)elapsed?.(duration)
   }
   if(error)reject(error)
   else if(ended&&(!started||max<=0))reject(unavailable())
   else resolve(ended)
  }
  if(signal.aborted){stop();return}
  signal.addEventListener('abort',stop,{once:true})
  window.addEventListener('pagehide',interrupt)
  document.addEventListener('freeze',interrupt)
  try{
   audio.src=url
   audio.defaultPlaybackRate=rate
   audio.playbackRate=rate
   audio.preservesPitch=true
   audio.onplaying=()=>{
    if(finished||audio.src!==url||audio.paused)return
    clearTimeout(suspension)
    if(started)return
    clearTimeout(timeout)
    started=true
    first=performance.now()
    const expected=Number.isFinite(audio.duration)?audio.duration:Math.max(10,length*.5)
    watchdog=setTimeout(interrupt,Math.max(8000,expected*1000/rate+5000))
    boundary?.(0,length)
   }
   audio.ontimeupdate=observe
   audio.onended=()=>{if(audio.ended)finish(undefined,true)}
   audio.onerror=()=>{if(audio.error)fail()}
   audio.onpause=()=>{
    if(!started||!audio.paused||audio.ended)return
    clearTimeout(suspension)
    suspension=setTimeout(interrupt,750)
   }
   void audio.play().catch(fail)
  }catch{fail()}
 })
}

// undefined means the clip is unavailable and the native synthesizer can
// still be tried. A genuine stop or interruption must never start a fallback.
export async function playClip(index:number,opts:MediaOptions){
 const source=library
 if(!source||opts.signal.aborted||!source.canListen())return false
 const mobile=appleMobile()
 const context=mobile&&opts.rate===1?startBuffer():undefined
 const audio=player??=new Audio()
 const current=()=>!opts.signal.aborted&&source===library&&player===audio&&source.canListen()
 const cached=recent.get(index)
 let clip=cached
 if(!clip){
  if(window.navigator.onLine===false)return
  const release=mobile&&!context&&window.navigator.userActivation?.isActive!==false?leadIn(audio):undefined
  const fetchController=new AbortController()
  pending=fetchController
  const abort=()=>fetchController.abort()
  opts.signal.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(abort,4800)
  try{
   // A provider may still be refreshing the session and cannot always
   // cancel that operation. Stop waiting as soon as listening is cancelled.
   clip=await Promise.race([
    source.read(index,fetchController.signal),
    new Promise<undefined>(resolve=>{
     if(fetchController.signal.aborted)resolve(undefined)
     else fetchController.signal.addEventListener('abort',()=>resolve(undefined),{once:true})
    })
   ])
  }catch{/* Native speech may still be available offline. */}
  finally{
   clearTimeout(timer)
   if(pending===fetchController)pending=undefined
   opts.signal.removeEventListener('abort',abort)
   release?.()
  }
  if(!current())return false
  if(!clip?.size||fetchController.signal.aborted)return
  if(recent.size>=24)recent.delete(recent.keys().next().value!)
  recent.set(index,clip)
 }
 if(context){
  const decoded=await decodeTrack(context,clip,opts.signal)
  if(!current())return false
  if(decoded){
   for(let n=0;n<opts.repeats;n++){
    const state=await playBuffer(context,decoded,opts)
    if(state==='interrupted')throw new SpeechInterrupted()
    if(state==='stopped'||!current())return false
   }
   return true
  }
 }
 const url=URL.createObjectURL(clip)
 try{
  for(let n=0;n<opts.repeats;n++){
   try{
    if(!await track(audio,url,opts)||!current())return false
   }catch(error){
    if(error instanceof UnsupportedMedia&&!n)return
    throw error
   }
  }
  return true
 }finally{
  if(audio.src===url)audio.removeAttribute('src')
  URL.revokeObjectURL(url)
 }
}
