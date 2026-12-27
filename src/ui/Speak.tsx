import { useEffect,useRef,useState } from 'react'
import {flushSync} from 'react-dom'
import { Keyboard,Mic,Square } from 'lucide-react'
import { prepareRecognition,recognitionCue,silence } from '../voice'
import {appleMobile,hasMedia} from '../media/clips'
import {Dialog} from './primitives'
import {useApp} from '../app'

type Recognition={
 lang:string;interimResults:boolean;continuous:boolean;start:()=>void;abort:()=>void;stop:()=>void
 onstart?:(()=>void)|null
 onspeechstart?:(()=>void)|null
 onspeechend?:(()=>void)|null
 onaudioend?:(()=>void)|null
 onresult:((e:{results:SpeechRecognitionResultList})=>void)|null
 onerror:((e:{error:string})=>void)|null
 onend:(()=>void)|null
}
const w=window as typeof window & {SpeechRecognition?:new()=>Recognition,webkitSpeechRecognition?:new()=>Recognition}
const Recognizer=w.SpeechRecognition||w.webkitSpeechRecognition
let consentFor:string|undefined
let previousAppleRequest:string|undefined
function release(r:Recognition,stop=false){
 r.onstart=null
 r.onspeechstart=null
 r.onspeechend=null
 r.onaudioend=null
 r.onresult=null
 r.onend=null
 r.onerror=null
 if(stop)try{r.abort()}catch{/* The browser may already have stopped this recording. */}
}

function recognitionError(code:string){
 switch(code){
  case 'not-allowed':
  case 'NotAllowedError':
  case 'SecurityError':
   return '마이크 접근이 꺼져 있어요. 기기 권한을 확인하거나 입력 문제로 바꿔 주세요.'
  case 'service-not-allowed':
  case 'language-not-supported':
   return '이 환경에서는 영어 음성 인식을 사용할 수 없어요. 입력 문제로 바꿀 수 있어요.'
  case 'audio-capture':
  case 'NotFoundError':
  case 'NotReadableError':
   return '마이크를 사용할 수 없어요. 연결 상태와 다른 앱의 마이크 사용을 확인해 주세요.'
  case 'network':
   return '음성 인식 서비스에 연결하지 못했어요. 연결을 확인하고 다시 시도해 주세요.'
  case 'no-speech':
   return '말소리를 듣지 못했어요. 다시 시도해 주세요.'
  case 'aborted':
  case 'AbortError':
   return '음성 인식을 중단했어요. 다시 말하거나 입력 문제로 바꿀 수 있어요.'
  default:
   return '소리를 인식하지 못했어요. 다시 시도하거나 입력 문제로 바꿔 주세요.'
 }
}

export function Speak({answer,record,fallback,paused,onCapture}:{answer:string,record:(value:string)=>void,fallback:()=>void,paused:boolean,onCapture:(active:boolean)=>void}){
 const owner=useApp().cloud.user.id
 const ref=useRef<Recognition|null>(null)
 const [error,setError]=useState(!Recognizer?'이 브라우저에서는 음성 인식을 지원하지 않아요.':'')
 const [listening,setListening]=useState(false)
 const [opening,setOpening]=useState(false)
 const [ask,setAsk]=useState(false)
 const timeout=useRef<number|undefined>(undefined)
 const ending=useRef(false)
 const cue=useRef<symbol|undefined>(undefined)
 const [canRetryWithCue,setCanRetryWithCue]=useState(false)
 const [prompting,setPrompting]=useState(false)
 const cueSupported=!!Recognizer&&appleMobile()&&(hasMedia()||!!window.speechSynthesis&&!!window.SpeechSynthesisUtterance)
 function capture(active:boolean){
  ending.current=false
  setListening(active)
  if(!active){setOpening(false);setPrompting(false)}
  onCapture(active)
 }
 function abort(){
  clearTimeout(timeout.current)
  if(cue.current){cue.current=undefined;silence()}
  const r=ref.current
  if(r){ref.current=null;release(r,true)}
 }
 function interrupt(){
  if(!ref.current&&!cue.current)return
  abort()
  capture(false)
  if(appleMobile())setCanRetryWithCue(true)
  setError(recognitionError('aborted'))
 }
 useEffect(()=>{
  if(paused)interrupt()
 },[paused])
 useEffect(()=>{
  const hide=()=>{if(document.hidden)interrupt()}
  window.addEventListener('dayling-pause',interrupt)
  window.addEventListener('dayling-playback',interrupt)
  window.addEventListener('pagehide',interrupt)
  window.addEventListener('offline',interrupt)
  document.addEventListener('visibilitychange',hide)
  return ()=>{
   abort()
   document.removeEventListener('visibilitychange',hide)
   window.removeEventListener('dayling-pause',interrupt)
   window.removeEventListener('dayling-playback',interrupt)
   window.removeEventListener('pagehide',interrupt)
   window.removeEventListener('offline',interrupt)
  }
 },[])
 function replace(){
  abort()
  capture(false)
  setAsk(false)
  fallback()
 }
 function consent(){
  consentFor=owner
  // Close the dialog and restore focus *before* iOS asks for permission.
  // Do it on this tap so a foreground change cannot restart the recorder.
  if(appleMobile())flushSync(()=>setAsk(false))
  else setAsk(false)
  void listen()
 }
 async function listen(withCue=false){
  if(!Recognizer||paused||(appleMobile()&&document.hidden))return
  if(withCue&&(!cueSupported||!canRetryWithCue||consentFor!==owner||ref.current||cue.current))return
  if(cue.current){interrupt();return}
  if(!navigator.onLine){setError('오프라인에서는 음성 인식이 제한돼요. 입력 문제로 바꾸거나 연결 후 다시 시도해 주세요.');return}
  if(consentFor!==owner){setAsk(true);return}
  if(ref.current){
   if(ending.current)return
   // Some engines never send an end event. Don't leave a retry blocked.
   ending.current=true
   clearTimeout(timeout.current)
   const current=ref.current
   timeout.current=window.setTimeout(()=>{if(ref.current===current)interrupt()},2500)
   try{current.stop()}catch{interrupt()}
   return
  }
  abort()
  if(!withCue)setCanRetryWithCue(false)
  try{
    const apple=appleMobile()
    const pending=withCue?recognitionCue():prepareRecognition(previousAppleRequest===owner)
    if(pending){
     const token=Symbol()
     cue.current=token
     setError('')
     capture(true)
     setPrompting(withCue)
     setOpening(!withCue)
     const done=await Promise.resolve(pending).catch(()=>false)
     // Cancelling, starting another player, leaving or changing accounts
     // invalidates this gesture even if an old playback promise settles.
     if(cue.current!==token)return
     cue.current=undefined
     setPrompting(false)
     if(!done||document.hidden||!navigator.onLine||consentFor!==owner){
      // A blocked local speech engine must not trap every subsequent tap.
      previousAppleRequest=undefined
      capture(false)
      setCanRetryWithCue(true)
      setError(withCue?'준비 안내가 중단됐어요. 마이크를 눌러 바로 말하거나 입력 문제로 바꿔 주세요.':
       '마이크를 준비하지 못했어요. 다시 누르거나 입력 문제로 바꿔 주세요.')
      return
     }
    }
    const r=new Recognizer()
    ref.current=r
    r.lang='en-US'
    r.continuous=false
    r.interimResults=apple
    let captured=false
    let started=!('onstart' in r)
    let speech=false
    let finishing=false
    function stopWaiting(){
     if(ref.current!==r||captured)return
     abort()
     capture(false)
     setCanRetryWithCue(true)
     setError(speech?'인식 결과가 오지 않았어요. 다시 말하거나 입력 문제로 바꿀 수 있어요.':
      '말소리가 전달되지 않았어요. 다시 말하거나 입력 문제로 바꿀 수 있어요.')
    }
    function waitForResult(ms:number){
     clearTimeout(timeout.current)
     timeout.current=window.setTimeout(stopWaiting,ms)
    }
    function startedListening(){
     if(ref.current!==r||captured||ending.current||finishing||speech)return
     started=true
     setOpening(false)
     if(apple)waitForResult(10000)
     else{
      clearTimeout(timeout.current)
      timeout.current=window.setTimeout(()=>{if(ref.current===r)interrupt()},60000)
     }
    }
    r.onstart=startedListening
    if(apple){
     // Some WebKit sessions fire start, then never deliver speech, an
     // error or end. Allow long answers once actual speech is detected.
     r.onspeechstart=()=>{
      if(ref.current!==r||captured||ending.current||speech||finishing)return
      speech=started=true
      setOpening(false)
      waitForResult(60000)
     }
     r.onspeechend=r.onaudioend=()=>{
      if(ref.current!==r||captured||ending.current||finishing)return
      finishing=true
      waitForResult(4500)
     }
    }
    r.onresult=e=>{
     if(ref.current!==r||captured)return
     const result=e.results[0]
     const value=result?.[0]?.transcript
     if(!value?.trim())return
     // Interim words signal progress only. They are never shown, saved
     // as a draft or used in grading.
     if(apple&&result.isFinal===false){r.onspeechstart?.();return}
     captured=true
     setCanRetryWithCue(true)
     setOpening(false)
     record(value.trim().slice(0,1000))
     setError('')
     // The result is final in single-shot mode. Give Safari time to end
     // capture, but free the mic if the terminal event never arrives.
     clearTimeout(timeout.current)
     timeout.current=window.setTimeout(()=>{
      if(ref.current!==r)return
      abort()
      capture(false)
     },apple?4000:1200)
    }
    r.onerror=e=>{
     if(ref.current!==r)return
     clearTimeout(timeout.current)
     ref.current=null
     release(r)
     if(apple&&['not-allowed','service-not-allowed'].includes(e.error))previousAppleRequest=undefined
     if(!captured)setCanRetryWithCue(e.error==='aborted'||e.error==='no-speech')
     if(!captured)setError(!started&&e.error==='aborted'?
      '말하기를 시작하기 전에 인식이 중단됐어요. 마이크를 다시 누르거나 입력 문제로 바꿔 주세요.':recognitionError(e.error))
     capture(false)
    }
    r.onend=()=>{
     if(ref.current!==r)return
     ref.current=null
     release(r)
     clearTimeout(timeout.current)
     capture(false)
     if(!captured){setCanRetryWithCue(true);setError(recognitionError('no-speech'))}
    }
    // A second attempt can fail. Keep the last transcript until we have a new one.
    setError('')
    capture(true)
    setOpening(!started)
    if(started)startedListening()
    else timeout.current=window.setTimeout(()=>{
     if(ref.current!==r||started||captured)return
     abort()
     capture(false)
     setCanRetryWithCue(true)
     setError('마이크가 응답하지 않아요. 다시 시도하거나 입력 문제로 바꿔 주세요.')
    },15000)
    if(apple)previousAppleRequest=owner
    r.start()
  }catch(error){
   if(appleMobile())previousAppleRequest=undefined
   abort()
   capture(false)
   setError(error instanceof DOMException?recognitionError(error.name):'마이크를 시작하지 못했어요. 다시 시도하거나 입력 문제로 바꿔 주세요.')
  }
 }
 return <div className="stack speech">
   {Recognizer&&<button className={'speak'+(listening?' listening':'')} onClick={()=>listen()} aria-label={listening?'말하기 중지':'말하기 시작'}>{listening?<Square fill="currentColor"/>:<Mic size={30}/>}</button>}
   <p aria-live="polite">{prompting?'‘Ready’ 안내가 끝나면 말해 주세요.':opening?'마이크를 준비하고 있어요…':listening?'듣고 있어요…':error||answer||'마이크를 누르고 말해 보세요.'}</p>
   {error&&answer&&!listening&&<div className="sub">이전 답을 유지했어요. <span lang="en">{answer}</span></div>}
   {cueSupported&&canRetryWithCue&&!listening&&<button className="minor" onClick={()=>listen(true)}>‘Ready’ 안내 후 다시 말하기</button>}
   <button className="text-action" onClick={replace}><Keyboard size={18}/> 입력 문제로 바꾸기</button>
   {ask&&<Dialog title="음성 인식 사용" close={()=>setAsk(false)}>
     <div className="stack"><p>발화 내용을 확인하려면 마이크 접근이 필요해요. 브라우저에 따라 음성이 인식 서비스로 전송될 수 있어요.</p>
     <p>앱에는 인식된 글자만 학습 기록으로 남고 녹음 파일은 저장하지 않아요.</p>
     <button className="primary" onClick={consent}>동의하고 말하기</button>
     <button className="minor" onClick={replace}>입력 문제로 바꾸기</button></div>
   </Dialog>}
 </div>
}
