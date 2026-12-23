import type {Prefs} from './domain/model'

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
 const list=voices(opts.ko)
 if(!list.length&&synth.getVoices().length)throw new Error('해당 언어 음성이 없어요.')
 const voice=(!opts.ko&&list.find(v=>v.voiceURI===prefs.voice))||list.find(v=>v.localService)||list[0]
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
    const limit=Math.max(7000,piece.text.length*420/u.rate+2000)
    function report(){
      if(audible===undefined)return
      const duration=performance.now()-audible
      audible=undefined
      if(duration>0&&duration<=limit)opts.elapsed?.(duration)
    }
    function playing(){
      if(settled||audible!==undefined)return
      audible=performance.now()
      started=true
      opts.boundary?.(piece.start,piece.text.length)
    }
    function finish(error=false,e?:SpeechSynthesisEvent){
     if(settled)return
     settled=true
     clearTimeout(timeout)
     stopCurrent=undefined
     if(!started&&e?.elapsedTime&&e.elapsedTime>0){
       opts.elapsed?.(Math.min(e.elapsedTime*1000,performance.now()-scheduled,limit))
     }
     report()
     if(error)reject(new Error('음성을 재생할 수 없어요.'))
     else resolve()
    }
    const timeout=setTimeout(()=>{finish(true);synth.cancel()},limit)
    stopCurrent=()=>finish()
    u.onstart=playing
    u.onresume=playing
    u.onpause=report
    u.onend=e=>finish(false,e)
    u.onerror=()=>finish(true)
    u.onboundary=e=>{
      if(settled)return
      playing()
      if(e.name==='sentence')return
      const n=e.charIndex
      if(n<0||n>=piece.text.length)return
      const length=e.charLength||piece.text.slice(n).split(/\s/)[0].length
      if(length>0)opts.boundary?.(piece.start+n,Math.min(length,piece.text.length-n))
    }
    try{synth.speak(u)}catch{finish(true)}
   })
  }
 }
 return token===playback
}
