import { useEffect,useRef,useState } from 'react'
import { Keyboard,Mic,Square } from 'lucide-react'
import { silence } from '../voice'
import {Dialog} from './primitives'

type Recognition={
 lang:string;interimResults:boolean;continuous:boolean;start:()=>void;abort:()=>void;stop:()=>void
 onresult:((e:{results:{transcript:string}[][]})=>void)|null
 onerror:((e:{error:string})=>void)|null
 onend:(()=>void)|null
}
const w=window as typeof window & {SpeechRecognition?:new()=>Recognition,webkitSpeechRecognition?:new()=>Recognition}
const Recognizer=w.SpeechRecognition||w.webkitSpeechRecognition
let consent=false
export function Speak({answer,record,fallback}:{answer:string,record:(value:string)=>void,fallback:()=>void}){
 const ref=useRef<Recognition|null>(null)
 const [error,setError]=useState(!Recognizer?'이 브라우저에서는 음성 인식을 지원하지 않아요.':'')
 const [listening,setListening]=useState(false)
 const [ask,setAsk]=useState(false)
 useEffect(()=>()=>{if(ref.current){ref.current.onresult=null;ref.current.onend=null;ref.current.onerror=null;ref.current.abort()}},[])
 function listen(){
  if(!Recognizer)return
  if(!consent){setAsk(true);return}
  if(listening){ref.current?.stop();return}
  silence()
  try{
    const r=new Recognizer()
    ref.current=r
    r.lang='en-US'
    r.continuous=false
    r.interimResults=false
    let captured=false
    r.onresult=e=>{
     const value=e.results[0]?.[0]?.transcript
     if(value){captured=true;record(value);setError('')}
    }
    r.onerror=e=>{
     captured=true
     setError(e.error==='not-allowed'?'마이크 접근이 꺼져 있어요. 기기 권한을 확인하거나 입력 문제로 바꿔 주세요.':'소리를 인식하지 못했어요. 다시 시도하거나 입력 문제로 바꿔 주세요.')
     setListening(false)
    }
    r.onend=()=>{setListening(false);if(!captured)setError('말소리를 듣지 못했어요. 다시 시도해 주세요.')}
    record('')
    setError('')
    setListening(true)
    r.start()
  }catch{setListening(false);setError('마이크를 시작하지 못했어요.')}
 }
 return <div className="stack speech">
   {Recognizer&&<button className={'speak'+(listening?' listening':'')} onClick={listen} aria-label={listening?'말하기 중지':'말하기 시작'}>{listening?<Square fill="currentColor"/>:<Mic size={30}/>}</button>}
   <p aria-live="polite">{error||answer||(listening?'듣고 있어요…':'마이크를 누르고 말해 보세요.')}</p>
   <button className="text-action" onClick={fallback}><Keyboard size={18}/> 입력 문제로 바꾸기</button>
   {ask&&<Dialog title="음성 인식 사용" close={()=>setAsk(false)}>
     <div className="stack"><p>발화 내용을 확인하려면 마이크 접근이 필요해요. 브라우저에 따라 음성이 인식 서비스로 전송될 수 있어요.</p>
     <p>앱에는 인식된 글자만 학습 기록으로 남고 녹음 파일은 저장하지 않아요.</p>
     <button className="primary" onClick={()=>{consent=true;setAsk(false);listen()}}>동의하고 말하기</button>
     <button className="minor" onClick={fallback}>입력 문제로 바꾸기</button></div>
   </Dialog>}
 </div>
}
