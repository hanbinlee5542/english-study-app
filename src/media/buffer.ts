// A user gesture can become inactive before the authorized file arrives.
// Resume the playback context at the tap and decode in memory. A recording
// session must never be reassigned to a speaker-only category.
let context:AudioContext|undefined
let closing:Promise<boolean>|undefined
// Closing an output context is asynchronous on iOS. A later microphone
// request may arrive before the previous playback route has been released.
export function closingOutput(){return closing}
export function releaseBuffer(){
 const old=context
 context=undefined
 if(!old||old.state==='closed')return
 const pending=old.close().then(()=>true,()=>false)
 const wait=closing?Promise.all([closing,pending]).then(all=>all.every(Boolean)):pending
 closing=wait
 void wait.then(()=>{if(closing===wait)closing=undefined})
}
export function startBuffer(){
 try{
  const session=(window.navigator as Navigator&{audioSession?:{type?:string}}).audioSession
  if(session?.type!=='playback'||typeof AudioContext==='undefined')return
  const ctx=context?.state!=='closed'&&context?context:(context=new AudioContext())
  if(ctx.state!=='running')void ctx.resume().catch(()=>{})
  return ctx
 }catch{/* The native media element can still be used. */}
}

type Options={signal:AbortSignal,length:number,boundary?:(n:number,len:number)=>void,elapsed?:(ms:number)=>void}
export async function decodeTrack(ctx:AudioContext,clip:Blob,signal:AbortSignal){
 let timer:ReturnType<typeof setTimeout>|undefined
 let finish:(() => void)|undefined
 try{
  const result=await Promise.race([
   clip.arrayBuffer().then(bytes=>ctx.decodeAudioData(bytes)),
   new Promise<undefined>(resolve=>{
    finish=()=>resolve(undefined)
    signal.addEventListener('abort',finish,{once:true})
    timer=setTimeout(finish,3000)
   })
  ])
  if(!signal.aborted&&ctx.state==='running'&&result?.duration&&Number.isFinite(result.duration))return result
 }catch{/* Fall back to the HTML media decoder. */}
 finally{
  clearTimeout(timer)
  if(finish)signal.removeEventListener('abort',finish)
 }
}
export function playBuffer(ctx:AudioContext,buffer:AudioBuffer,options:Options){
 return new Promise<'completed'|'stopped'|'interrupted'>((resolve,reject)=>{
  const {signal,length,boundary,elapsed}=options
  if(signal.aborted){resolve('stopped');return}
  const source=ctx.createBufferSource()
  source.buffer=buffer
  source.connect(ctx.destination)
  const start=ctx.currentTime
  let done=false
  const watchdog=setTimeout(interrupt,buffer.duration*1000+3500)
  function finish(reason:'completed'|'stopped'|'interrupted'){
   if(done)return
   done=true
   const seconds=Math.max(0,Math.min(buffer.duration,ctx.currentTime-start))
   clearTimeout(watchdog)
   signal.removeEventListener('abort',stop)
   ctx.removeEventListener('statechange',state)
   document.removeEventListener('freeze',interrupt)
   window.removeEventListener('pagehide',interrupt)
   source.onended=null
   if(reason!=='completed')try{source.stop()}catch{/* Never started. */}
   source.disconnect()
   if(seconds>0)elapsed?.(seconds*1000)
   if(reason==='completed'&&seconds<buffer.duration*.9)reason='interrupted'
   resolve(reason)
  }
  function interrupt(){finish('interrupted')}
  function state(){if(ctx.state!=='running')interrupt()}
  function stop(){finish('stopped')}
  signal.addEventListener('abort',stop,{once:true})
  ctx.addEventListener('statechange',state)
  document.addEventListener('freeze',interrupt)
  window.addEventListener('pagehide',interrupt)
  source.onended=()=>finish('completed')
  try{
   source.start()
   boundary?.(0,length)
  }catch(error){
   reject(error)
   interrupt()
  }
 })
}
