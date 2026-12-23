import type {Prefs} from './domain/model'

export class SpeechInterrupted extends Error {
 constructor(){super('음성 재생이 중단됐어요.')}
}

let stopCurrent:(()=>void)|undefined
let playback=0
export function silence(){
 playback++
 stopCurrent?.()
 window.speechSynthesis?.cancel()
}
type SpeechOptions={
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
export async function say(text:string,prefs:Prefs,opts:SpeechOptions={}){
 silence()
 const token=playback
 const synth=window.speechSynthesis
 if(!synth||!window.SpeechSynthesisUtterance||!text.trim())throw new Error('음성을 지원하지 않는 환경이에요.')
 const available=voices(opts.ko)
 const offline=typeof navigator!=='undefined'&&navigator.onLine===false
 const voice=preferredVoice(available,opts.ko?'':prefs.voice,!offline)
 if(!voice&&synth.getVoices().length)throw new Error('해당 언어 음성이 없어요.')
 const pieces=speechParts(text,opts.chunks)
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
