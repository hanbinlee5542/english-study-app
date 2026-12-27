import {Fragment,useEffect,useMemo,useState} from 'react'
import type {DictionaryReply} from '../beta/dictionary'
import {externalMeaning,localMeanings} from '../domain/answerMeaning'
import type {Item} from '../domain/model'

const messages={
 missing:'사전에서 찾을 수 없는 단어예요. 철자를 확인해 보세요.',
 offline:'오프라인이라 외부 사전에 연결할 수 없어요.',
 unavailable:'내장 사전에 없는 표현이에요. 지금은 외부 사전을 사용할 수 없어요.',
 limited:'사전 요청이 많아 잠시 조회를 쉬고 있어요.',
 quota:'이번 달 무료 사전 조회 한도를 모두 사용했어요.',
 error:'외부 사전에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.',
 restricted:'내장 사전에서 찾지 못했어요. 외부 조회는 짧은 영어 표현만 가능해요.'
}

// The parent keys this component by the submitted attempt. Never save remote
// meanings to the profile or let a late reply update another answer.
export function AnswerMeaning({answer,bank,enabled}:{answer:string,bank:Item[],enabled:boolean}){
 const local=useMemo(()=>localMeanings(bank,answer),[bank,answer])
 const [reply,setReply]=useState<DictionaryReply>()
 useEffect(()=>{
  if(local.length)return
  const request=new AbortController()
  const timer=setTimeout(()=>{
   request.abort()
   setReply({kind:'error'})
  },8000)
  void externalMeaning(answer,enabled,globalThis.daylingAccess,request.signal).then(value=>{
   clearTimeout(timer)
   if(!request.signal.aborted)setReply(value)
  })
  return ()=>{clearTimeout(timer);request.abort()}
 },[local,answer,enabled])
 return <small className="answer-meaning" aria-live="polite" aria-atomic="true">
  {local.length?local.map(({base,meanings},index)=><Fragment key={base}>
    {index>0&&' / '}{base&&<><span lang="en">{base}</span> · </>}{meanings.join(' · ')}
  </Fragment>):!reply?'뜻을 찾고 있어요.':reply.kind==='found'?
   <>{reply.meanings.join(' · ')}<br/>Microsoft Translator 자동 번역</>:messages[reply.kind]}
 </small>
}
