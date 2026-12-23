import type { Prefs } from './domain/model'
let stopCurrent:(()=>void)|undefined
export function silence(){
 stopCurrent?.()
 window.speechSynthesis?.cancel()
}
type SpeechOptions={speed?:number,ko?:boolean,once?:boolean,boundary?:(pos:number,length:number)=>void}
export function voices(ko=false){
 return (window.speechSynthesis?.getVoices()??[]).filter(v=>(ko?/^ko[-_]KR/i:/^en[-_]US/i).test(v.lang))
}
export async function say(text:string,prefs:Prefs,opts:SpeechOptions={}){
 silence()
 const synth=window.speechSynthesis
 if(!synth||!window.SpeechSynthesisUtterance)throw new Error('음성을 지원하지 않는 환경이에요.')
 const list=voices(opts.ko)
 if(!list.length&&synth.getVoices().length)throw new Error('해당 언어 음성이 없어요.')
 let running=true
 for(let i=0;i<(opts.once?1:prefs.repeats)&&running;i++){
  const u=new SpeechSynthesisUtterance(text)
  u.lang=opts.ko?'ko-KR':'en-US'
  const voice=list.find(v=>v.voiceURI===prefs.voice)??list.find(v=>v.localService)??list[0]
  if(voice)u.voice=voice
  u.rate=prefs.audioRate*(opts.speed??1)
  await new Promise<void>((resolve,reject)=>{
    let settled=false
    function finish(error=false){
     if(settled)return
     settled=true
     clearTimeout(timeout)
     stopCurrent=undefined
     if(error)reject(new Error('음성을 재생할 수 없어요.'))
     else resolve()
    }
    const timeout=setTimeout(()=>{finish(true);synth.cancel()},Math.max(7000,text.length*400/u.rate))
    stopCurrent=()=>{running=false;finish()}
    u.onend=()=>finish()
    u.onerror=()=>finish(true)
    u.onboundary=e=>opts.boundary?.(e.charIndex,e.charLength||text.slice(e.charIndex).split(' ')[0].length)
    synth.speak(u)
  })
 }
 return running
}
