import { useState } from 'react'
import { CircleCheck, CircleX, BookOpen,ChevronDown, Lightbulb } from 'lucide-react'
import { useApp } from '../app'
import { type Item,type Question,type Attempt,labels } from '../domain/model'
import {relatedTo} from '../domain/relations'
import {inSense} from '../domain/senses'
import {findWord} from '../content/forms'
import {alignment,solutions,normalize,semanticDifference} from '../domain/grade'
import {adjust} from '../domain/session'
import { GrammarLink } from './Grammar'
import { Save,Listen } from './primitives'

export function Explanation({item,expanded=false,onInspect}:{item:Item,expanded?:boolean,onInspect?:(other:Item)=>void}){
 const [open,setOpen]=useState(expanded)
 const {items,setOverlay}=useApp()
 const inspect=onInspect??((other:Item)=>setOverlay({type:'detail',item:other}))
 const links=relatedTo(item)
 function relations(title:string,list?:Item[]){
  if(!list?.length)return null
  return <div><strong>{title}</strong><div className="chips">{list.map(other=>
    <button key={other.id+other.ko} type="button" onClick={()=>inspect(other)}>
      <span lang="en">{other.en}</span> · {other.ko}
    </button>)}</div></div>
 }
 const words=item.en.match(/[A-Za-z'-]+/g)??[]
 const found=[...new Set(words.map(w=>findWord(w)??items.get('base-'+w.toLowerCase())))].filter((w):w is Item=>!!w&&w.id!==item.id)
 const chunked=!!item.chunks
 return <div className="explanation">
  {!expanded&&<button className="spread expand" aria-expanded={open} onClick={()=>setOpen(!open)}><BookOpen size={18}/>자세한 해설<ChevronDown size={18}/></button>}
  {open&&<div className="explain-body stack">
   {item.ipa&&<p>{item.pos} · /{item.ipa}/</p>}
   {item.tip&&<div><p><strong>{item.grammar||'학습 팁'}</strong>{item.tip}</p>{item.grammar&&<GrammarLink name={item.grammar}/>}</div>}
   {item.example&&<div><strong>예문</strong><div className="row"><span lang="en">{item.example}</span><Listen phrase={item.example}/></div><p className="sub">{item.exampleKo}</p></div>}
   {item.related&&<p><strong>관련 표현</strong>{item.related}</p>}
   {item.alt?.length?<p><strong>이렇게도 말해요</strong>{item.alt.join(' · ')}</p>:null}
   {item.senses?.map(s=>s.ko===item.ko?null:<div key={s.ko} className="other-sense">
      <button type="button" className="text-action accent" aria-label={s.ko+' 뜻 상세 보기'} onClick={()=>inspect(inSense(item,s.ko))}>{s.pos} · {s.context||s.topic}<ChevronDown size={15} style={{transform:'rotate(-90deg)'}}/></button>
      <p>{[s.ko,...s.meanings].join(' · ')}{s.ipa!==item.ipa?' /'+s.ipa+'/':''}</p>
      {s.example&&<><div className="row"><span lang="en">{s.example}</span><Listen phrase={s.example}/></div><p className="sub">{s.exampleKo}</p></>}
    </div>)}
   {item.meanings?.length?<p><strong>함께 인정하는 뜻</strong>{item.meanings.join(' · ')}</p>:null}
   {relations('유의어',links?.similar)}
   {relations('반의어',links?.opposite)}
   {item.synonym&&<p><strong>유의어</strong>{item.synonym}</p>}
   {item.opposite&&<p><strong>반의어</strong>{item.opposite}</p>}
   {item.variants&&<p><strong>활용형</strong>{item.variants}</p>}
   {chunked&&<div><strong>끊어 듣기</strong>{item.chunks?.map(([en,ko],i)=><div className="spread chunk" key={i}><span>{en}<small>{ko}</small></span><Listen phrase={en}/></div>)}</div>}
   {item.literal&&<p><strong>직역</strong>{item.literal}</p>}
   {found.length>0&&<div><strong>문장 속 단어</strong><div className="chips">{found.map(i=><button key={i.id} onClick={()=>inspect(i)}>{i.en} · {i.ko}</button>)}</div></div>}
   {words.length>1&&<div><strong>단어별로 듣기</strong><div className="row word-listen">{[...new Set(words)].map(w=><span key={w}>{w}<Listen phrase={w} label={w+' 발음 듣기'}/></span>)}</div></div>}
   {!item.tip&&!item.example&&!item.related&&!links&&!chunked&&words.length===1&&<p>이 표현을 저장하고 나만의 예문과 메모를 추가해 보세요.</p>}
  </div>}
 </div>
}

export function Feedback({item,q,a}:{item:Item,q:Question,a:Attempt}){
 const {profile,update}=useApp()
 const correct=a.result==='correct',personal=a.result==='self',revealed=a.result==='revealed'
 const meaning=['meaning','choice','listen'].includes(q.type)
 const letter=q.type==='spelling'||q.type==='blank'
 const target=solutions(item,q)[0]
 const diff=correct||revealed||meaning?[]:alignment(a.answer,target,letter,profile.prefs.strict)
 const mismatch=diff.filter(x=>x.type!=='same')
 const semantic=meaning||correct||revealed?undefined:semanticDifference(a.answer,target)
 const typo=personal&&!meaning&&q.type!=='describe'&&mismatch.length===1&&mismatch[0].type==='typo'&&
  mismatch[0].to.length>=4&&alignment(mismatch[0].from,mismatch[0].to,true).filter(d=>d.type!=='same').length===1
 const keywords=item.keywords?.filter(w=>normalize(a.answer).split(' ').includes(w))
 const change=(rating:Attempt['rating'])=>update(p=>adjust(p,a.id,rating))
 return <div className="stack feedback">
  <div className={'result-label '+(personal||revealed?'compare':correct?'correct':'incorrect')} role="status">
   {personal||revealed?<Lightbulb/>:correct?<CircleCheck/>:<CircleX/>}
   {personal?meaning?'뜻을 직접 비교해 보세요':typo?'철자 한 글자가 달라요':'예문과 비교해 보세요':revealed?'정답을 확인했어요':correct?a.hint?'힌트와 함께 맞혔어요!':'정답이에요!':letter?'철자를 다시 살펴보세요':'한 번 더 연습해 봐요'}
  </div>
  {!correct&&!revealed&&<div className="answered"><small>내 답</small><span>{a.answer}</span></div>}
  <div className="solution">
   <div className="spread"><strong lang="en">{item.en}</strong><div className="row"><Listen phrase={item.en}/><Save item={item}/></div></div>
   <p>{item.ko}</p>
   {q.type==='blank'&&<p className="accent">빈칸 · {target}</p>}
   {semantic&&!personal&&<p className="sub">{semantic==='negative'?'부정 표현에 따라 뜻이 달라져요. 긍정과 부정을 확인해 보세요.':'숫자가 달라요. 수량과 시간을 확인해 보세요.'}</p>}
   {typo&&<p className="sub">입력한 ‘{mismatch[0].from}’과 예문의 ‘{mismatch[0].to}’를 비교해 보세요.</p>}
   {keywords&&<div className="sub"><p>그림의 핵심어 · {item.keywords?.join(', ')}</p><p>내가 쓴 핵심어 · {keywords.join(', ')||'없음'}</p></div>}
   {mismatch.length>0&&!personal&&<div className="diff">
    {letter?<div lang="en">{diff.map((d,i)=><span key={i} className={d.type}>{d.type==='extra'?<del>{d.from}</del>:d.to}</span>)}</div>:
     mismatch.map((d,i)=><span key={i} className={d.type}>{d.type==='missing'?'누락 '+d.to:d.type==='extra'?'추가 '+d.from:d.from+' → '+d.to}</span>)}
   </div>}
   {item.tip&&<p className="sub">{item.tip}</p>}
  </div>
  {personal?<div className="stack tight"><p className="sub">등록된 답과 달라 자동 채점을 보류했어요. 내 판단은 복습 일정에만 반영돼요.</p>
    <div className="chips"><button aria-pressed={a.selfOK===false} onClick={()=>change(1)}>다시 연습</button><button aria-pressed={a.selfOK===true} onClick={()=>change(3)}>뜻이 맞아요</button></div>
  </div>:correct&&!a.retry&&<div className="spread difficulty"><small>체감 난이도</small><div className="chips">{([2,3,4] as const).map(r=><button key={r} aria-pressed={a.rating===r} onClick={()=>change(r)}>{labels[r-1]}</button>)}</div></div>}
  <Explanation item={item}/>
 </div>
}
