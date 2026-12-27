import { Fragment, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { CircleCheck, CircleX, BookOpen, ChevronLeft, ChevronRight, ChevronDown, Lightbulb } from 'lucide-react'
import { useApp } from '../app'
import { type Item,type Question,type Attempt,labels,skillOf } from '../domain/model'
import {relatedTo} from '../domain/relations'
import {usageReading} from '../media/lines'
import {homophones,matchingHomophone,pronunciationExample} from '../domain/catalog'
import {exampleRuns} from '../domain/hints'
import {inSense} from '../domain/senses'
import {canStudy,materialState} from '../domain/validation'
import {notation,sentenceReading,tokensOf,wordLinks,contextualIpa,type Usage,type WordLink} from '../content/reading'
import {phraseFor} from '../content/anchors'
import {variantsOf} from '../content/forms'
import {silence} from '../voice'
import {pictureData,type Description} from '../content/scenes'
import {blankPrompt} from '../domain/blank'
import {spellingPrompt} from '../domain/p02'
import {amountLabel} from '../domain/quantities'
import {type Diff,asWords,normalize,check,strictFor,alignment,solutions,matchedAlternative,descriptionExamples,imageConcepts,semanticDifference,closestExample} from '../domain/grade'
import {adjust} from '../domain/session'
import {nextLabel,suggestEasy} from '../domain/progress'
import {manualChange,manuallyCompleted} from '../domain/manualMastery'
import { ComparedText, LocalComparison } from './Comparison'
import { Picture } from './Picture'
import { grammarFor } from '../content/grammar'
import { GrammarLink } from './Grammar'
import { Save,Listen } from './primitives'
import type {ExplanationPanel} from './useExplanation'
import { SavedFolder } from './BookmarkFolder'
import {AnswerMeaning} from './AnswerMeaning'
import {wrongSpelling} from '../domain/answerMeaning'

function ReadingComparison({item}:{item:Item}){
 const [open,setOpen]=useState(false)
 const panel=useId()
 const alternatives=[item]
 const sounds=new Set([item.ipa])
 for(const sense of item.senses??[]){
  if(!sense.ipa||sounds.has(sense.ipa))continue
  const other=inSense(item,sense.ko)
  if(!canStudy(other)||!pronunciationExample(other))continue
  sounds.add(sense.ipa)
  alternatives.push(other)
 }
 return <div className="reading-compare">
  <div className="spread">
   <p>{item.pos} · /{item.ipa}/</p>
   {alternatives.length>1&&<button type="button" className="text-action accent" aria-expanded={open} aria-controls={panel} onClick={()=>setOpen(!open)}>
    발음 비교<ChevronDown size={15} aria-hidden="true"/>
   </button>}
  </div>
  <div id={panel} hidden={!open}>
   {open&&<div className="reading-pairs" role="group" aria-label="뜻에 따른 발음">
    {alternatives.map(entry=><div key={entry.ko}>
     <div className="spread">
      <strong>{entry.ko} · /{entry.ipa}/</strong>
      <Listen phrase={entry.example!} label={entry.ko+' 예문 듣기'}/>
     </div>
     {materialState(entry)==='pending'&&<small>검토 중</small>}
     <ExampleText item={entry}/>
    </div>)}
    <small>기기 음성이 뜻에 맞게 읽지 못할 때는 발음 기호를 참고하세요.</small>
   </div>}
  </div>
 </div>
}

function SpellingDifference({diff}:{diff:Diff[]}){
 const index=diff.findIndex(d=>d.type!=='same')
 if(index<0)return null
 const first=diff[index]
 const letter=(text:string)=>text===' '?'공백':'‘'+text+'’'
 const message=first.type==='missing'?'빠진 글자 '+letter(first.to)
  :first.type==='extra'?'불필요한 글자 '+letter(first.from)
  :letter(first.from)+' → '+letter(first.to)
 const count=diff.filter(d=>d.type!=='same').length
 return <div className="letter-diff">
  <small>{count===1?'':`차이 ${count}곳 중 처음은 `}{index+1}번째 · {message}</small>
  <div lang="en">{diff.map((part,i)=><span key={i} className={part.type}>
   {part.type==='extra'?<del>{part.from===' '?'␣':part.from}</del>:part.to===' '&&part.type!=='same'?'␣':part.to}
  </span>)}</div>
 </div>
}

export function ExampleText({item}:{item:Item}){
 return <span className="example-text" lang="en">{exampleRuns(item).map((run,n)=>
  run.kind==='focus'?<mark key={n}>{run.text}</mark>:run.text
 )}</span>
}

type Lookup=(other:Item,usage?:Usage)=>{'data-lookup':string,onClick:(event:MouseEvent<HTMLButtonElement>)=>void}
function DictionaryLinks({links,lookup,selected,select}:{links:WordLink[],lookup:Lookup,selected:string,select:(token:string)=>void}){
 const panel=useId()
 const choices=useRef<HTMLDivElement>(null)
 const reveal=useRef(false)
 useLayoutEffect(()=>{
  if(!reveal.current)return
  reveal.current=false
  // Keep the first option in view even when a previous choice list collapsed above it.
  const group=choices.current
  if(group){
   group.previousElementSibling?.scrollIntoView({block:'nearest'})
   group.querySelector('button')?.scrollIntoView({block:'nearest'})
  }
 },[selected])
 return <div><strong>{links.some(link=>link.grammar)?'문장 속 단어와 문법':links.some(link=>link.item.level===2)?'문장 속 단어와 표현':'문장 속 단어'}</strong><div className="chips word-links" onKeyDown={event=>{
    if(event.key!=='Escape'||!selected)return
    event.preventDefault()
    event.stopPropagation()
    const opener=choices.current?.previousElementSibling
    if(opener instanceof HTMLButtonElement)opener.focus()
    select('')
  }}>
  {links.map(({item,token,choices:meanings,grammar,usage})=>{
    if(grammar)return <GrammarLink key={'!'+grammar+'|'+token} name={grammar} cue={token}/>
    const suffix=usage?'|'+usage.gloss:''
    if(!meanings)return <button key={item.id+'|'+item.ko+suffix} type="button" {...lookup(item,usage)}>
     {token.toLowerCase()!==item.en.toLowerCase()&&<span className="reading-form" lang="en">{token}{' '}</span>}
     <span className="reading-gloss"><span lang="en">{token.toLowerCase()!==item.en.toLowerCase()?'→ ':''}{item.en}</span> · {usage?.gloss??item.ko}</span>
    </button>
    const id=token+suffix
    const active=id===selected
    return <Fragment key={'?'+id}>
     <button type="button" aria-expanded={active} aria-controls={active?panel:undefined} onClick={()=>{
       reveal.current=!active
       select(active?'':id)
     }}>
      <span lang="en">{token}</span> · {usage?.gloss??('뜻 '+meanings.length+'개')}<ChevronDown size={14}/>
     </button>
     {active&&<div id={panel} ref={choices} className="word-meanings" role="group" aria-label={token+'의 뜻'}>
       <small>{usage?'이 문장에서는 ‘'+usage.gloss+'’라는 뜻이에요. 사전에 있는 다른 뜻도 볼 수 있어요.':'문장에 맞는 뜻을 선택하세요.'}</small>
       {meanings.map(i=><button type="button" key={i.id+'|'+i.ko} {...lookup(i)}>
         {i.en.toLowerCase()!==token.toLowerCase()&&<span lang="en">{i.en}</span>}<span>{i.ko}<small>{i.pos} · {i.context||i.topic}</small></span>
       </button>)}
     </div>}
    </Fragment>
  })}
 </div></div>
}

type ReaderView={index:number,open:boolean,token:string}
export type ReadingPosition={token:string,lookup:string,scroll:number,variant?:ReaderView,sample?:ReaderView}
type SentenceReader={view:ReaderView,change:(next:ReaderView)=>void,lookup:Lookup}
export function Explanation({item,panel,onInspect,position,preferred=0}:{item:Item,panel?:ExplanationPanel,preferred?:number,onInspect?:(other:Item,position:ReadingPosition,usage?:Usage)=>void,position?:ReadingPosition}){
 const open=panel?.open??true
 const bodyId=useId()
 const [selected,select]=useState(position?.token??'')
 const [variant,setVariant]=useState<ReaderView>(position?.variant??{index:preferred,open:false,token:''})
 const [sample,setSample]=useState<ReaderView>(position?.sample??{index:0,open:false,token:''})
 const {setOverlay,bank}=useApp()
 const opener=(prefix=''):Lookup=>(other,usage)=>{
  const key=prefix+other.id+'|'+other.ko+(usage?'|'+usage.gloss:'')
  return {'data-lookup':key,onClick:event=>{
    silence()
    event.currentTarget.focus({preventScroll:true})
    if(onInspect)onInspect(other,{variant,sample,token:selected,lookup:key,scroll:event.currentTarget.closest('dialog')?.scrollTop??0},usage)
    else setOverlay({type:'detail',item:other,usage})
  }}
 }
 const lookup=opener()
 const links=relatedTo(item)
 function relations(title:string,list?:Item[]){
  if(!list?.length)return null
  return <div><strong>{title}</strong><div className="chips">{list.map(other=>
    <button key={other.id+other.ko} type="button" {...lookup(other)}>
      <span lang="en">{other.en}</span> · {other.ko}
    </button>)}</div></div>
 }
 const words=tokensOf(item.en).filter(Boolean)
 const found=open?wordLinks(item):[]
 function readingFor(token:string){
  const link=found.find(l=>!l.ambiguous&&l.token===token)
  return usageReading(link?.usage?.gloss)??contextualIpa(item,token)??(link?.item.en===token.toLowerCase()?link.item.ipa:undefined)
 }
 const phrase=phraseFor(item)
 // Move a shared note beside the sentence being read. Closing the
 // example or changing alternatives restores the main explanation.
 const expandedNotes=open?[
  ...sample.open&&item.example?notation(item.example):[],
  ...variant.open&&item.level>=3&&item.alt?.length?notation(item.alt[Math.min(variant.index,item.alt.length-1)]):[]
 ]:[]
 const notes=open?notation(item.en).filter(n=>!expandedNotes.some(e=>e.short.toLowerCase()===n.short.toLowerCase()&&e.long===n.long)):[]
 const variants=variantsOf(item)
 const grammar=open?grammarFor(item):undefined
 const chunked=!!item.chunks
 const otherSenses=item.senses?.filter(s=>s.ko!==item.ko&&canStudy(inSense(item,s.ko)))??[]
 const chunks=chunked&&<div><strong>끊어 듣기</strong>{item.chunks?.map(([en,ko],i)=><div className="spread chunk" key={i}><span>{en}<small>{ko}</small></span><Listen phrase={en}/></div>)}</div>
 const terms=<>
   {found.length>0&&<DictionaryLinks links={found} lookup={lookup} selected={selected} select={select}/>}
   {words.length>1&&<div><strong>단어별로 듣기</strong><div className="row word-listen">{[...new Set(words)].map(w=><span key={w}>{w}<Listen phrase={w} ipa={readingFor(w)} label={w+' 발음 듣기'}/></span>)}</div></div>}
 </>
 return <div className="explanation">
  {panel&&<button ref={panel.button} type="button" className="spread expand" aria-expanded={open} aria-controls={open?bodyId:undefined} onClick={panel.toggle}>
   <BookOpen size={18}/>{open?'해설 닫기':'자세한 해설'}<ChevronDown size={18}/>
  </button>}
  {open&&<div id={bodyId} className="explain-body stack" role={panel?'region':undefined} aria-label={panel?'상세 해설':undefined}>
   {panel&&<>
    <div className="reading-expression">
     <div className="spread wrap"><strong lang="en">{item.en}</strong><div className="row"><Listen phrase={item.en} ipa={item.ipa} label="표현 다시 듣기"/><Save item={item}/></div></div>
     <p>{item.ko}</p>
     <SavedFolder item={item}/>
    </div>
    {chunks}
    {terms}
   </>}
   {item.ipa&&(pronunciationExample(item)?<ReadingComparison key={item.id+'|'+item.ko} item={item}/>:<p>{item.pos} · /{item.ipa}/</p>)}
   {(item.tip||grammar)&&<div>
    {item.tip&&<p><strong>{item.grammar||'학습 팁'}</strong>{item.tip}</p>}
    {grammar&&<GrammarLink name={grammar} showName={!item.grammar}/>}
   </div>}
   {phrase&&<div className="phrase-link"><strong>핵심 표현</strong>
    <div className="spread"><button type="button" className="text-action accent" {...lookup(phrase)}>
     <span lang="en">{phrase.en}</span><ChevronDown size={15} style={{transform:'rotate(-90deg)'}}/>
    </button><Listen phrase={phrase.en}/></div><p className="sub">{phrase.ko}</p>
   </div>}
   {item.example&&<ExampleSection item={item} en={item.example} reader={{view:sample,change:setSample,lookup:opener('sample|')}}/>}
   {item.related&&<p><strong>관련 표현</strong>{item.related}</p>}
   {item.alt?.length?item.level>=3?
    <SentenceExamples item={item} examples={item.alt.map(en=>[en])} reader={{view:variant,change:setVariant,lookup:opener('variant|')}}/>:
    <p><strong>{item.level===1?'함께 인정하는 표기':'이렇게도 말해요'}</strong>{item.alt.join(' · ')}</p>:null}
   {otherSenses.length<3&&otherSenses.map(s=><div key={s.ko} className="other-sense">
      <button type="button" className="text-action accent" aria-label={s.ko+' 뜻 상세 보기'} {...lookup(inSense(item,s.ko))}>{s.pos} · {s.context||s.topic}<ChevronDown size={15} style={{transform:'rotate(-90deg)'}}/></button>
      {materialState(inSense(item,s.ko))==='pending'&&<small>검토 중</small>}
      <p>{[s.ko,...s.meanings].join(' · ')}{s.ipa!==item.ipa?' /'+s.ipa+'/':''}</p>
      {s.example&&<><div className="row"><ExampleText item={inSense(item,s.ko)}/><Listen phrase={s.example}/></div><p className="sub">{s.exampleKo}</p></>}
    </div>)}
   {item.meanings?.length?<p><strong>함께 인정하는 뜻</strong>{item.meanings.join(' · ')}</p>:null}
   {relations('유의어',links?.similar)}
   {relations('반의어',links?.opposite)}
   {relations('발음이 비슷한 단어',homophones(item,bank))}
   {item.synonym&&<p><strong>유의어</strong>{item.synonym}</p>}
   {item.opposite&&<p><strong>반의어</strong>{item.opposite}</p>}
   {variants&&<p><strong>활용형</strong>{variants}</p>}
   {otherSenses.length>=3&&<div>
    <strong>다른 뜻 {otherSenses.length}개</strong>
    <div className="chips" role="group" aria-label="다른 뜻">{otherSenses.map(s=>{
     const description=s.pos+' · '+(s.context||s.topic)
     return <button type="button" key={s.ko} aria-label={s.ko+' 뜻 상세 보기'} aria-description={description}
       title={description} {...lookup(inSense(item,s.ko))}>
      {s.ko}{materialState(inSense(item,s.ko))==='pending'&&<small>검토 중</small>}<ChevronRight size={14} aria-hidden="true"/>
     </button>
    })}</div>
   </div>}
   {!panel&&chunks}
   {item.literal&&<p><strong>직역</strong>{item.literal}</p>}
   {!!notes.length&&<div><strong>표현 풀어 읽기</strong><ReadingNotes notes={notes}/></div>}
   {!panel&&terms}
   {!item.tip&&!grammar&&!item.example&&!item.related&&!links&&!chunked&&words.length===1&&<p>이 표현을 저장하고 나만의 예문과 메모를 추가해 보세요.</p>}
  </div>}
 </div>
}

function ReadingNotes({notes}:{notes:ReturnType<typeof notation>}){
 return notes.map(({short,long})=>{
  const translated=/[가-힣]/.test(long)
  const spoken=translated?short:long
  return <div className="spread reading-note" key={short+' '+long}>
   <span><span lang="en">{short}</span> → <span lang={translated?'ko':'en'}>{long}</span></span>
   <Listen phrase={spoken} label={spoken+' 표현 듣기'}/>
  </div>
 })
}

function ExampleSection({item,en,reader}:{item:Item,en:string,reader:SentenceReader}){
 const panel=useId()
 const reading=sentenceReading(item,en)
 const {open}=reader.view
 const useful=reading.links.length+reading.notes.length>0
 return <section className="example-section" aria-label="예문">
  <div className="spread">
   <strong>예문</strong>
   <div className="row">
    {useful&&<button type="button" className="text-action accent" aria-expanded={open} aria-controls={panel}
      aria-label={open?'예문 단어 접기':'예문 단어 보기'} onClick={()=>reader.change({...reader.view,open:!open,token:''})}>
     단어 {open?'접기':'보기'}<ChevronDown size={15}/>
    </button>}
    <Listen phrase={en} label="예문 듣기"/>
   </div>
  </div>
  <ExampleText item={item}/>
  {item.exampleKo&&<p className="sub">{item.exampleKo}</p>}
  <div hidden={!open} id={panel}>{useful&&open&&<CaptionTerms reading={reading} reader={reader}/>}</div>
 </section>
}

function CaptionTerms({reading:{links,notes},reader}:{reading:ReturnType<typeof sentenceReading>,reader?:SentenceReader}){
 const {setOverlay}=useApp()
 const [selected,select]=useState('')
 const lookup:Lookup=other=>({'data-lookup':other.id+'|'+other.ko,onClick:()=>{
   silence()
   setOverlay({type:'detail',item:other})
 }})
 return <div className="explain-body caption-terms stack tight">
   <ReadingNotes notes={notes}/>
   {!!links.length&&<DictionaryLinks links={links} lookup={reader?.lookup??lookup} selected={reader?.view.token??selected}
     select={token=>reader?reader.change({...reader.view,token}):select(token)}/>}
   {!links.length&&!notes.length&&<small>이 문장에서 연결할 수 있는 단어가 없어요.</small>}
 </div>
}

function CaptionTools({item,en,title,reader}:{item:Item,en:string,title:string,reader?:SentenceReader}){
 const [show,setShow]=useState(false)
 const open=reader?.view.open??show
 const toggle=()=>reader?reader.change({...reader.view,open:!open,token:''}):setShow(!show)
 const panel=useId()
 return <div className="caption-tools">
  <div className="spread">
   <button type="button" className="text-action" aria-expanded={open} aria-controls={panel}
    aria-label={title+' 단어 '+(open?'접기':'보기')} onClick={toggle}>
    <BookOpen size={16}/>단어 {open?'접기':'보기'}<ChevronDown size={15}/>
   </button>
   <Listen key={en} phrase={en} label={title+' 듣기'}/>
  </div>
  <div id={panel} hidden={!open}>
   {open&&<CaptionTerms key={en} reading={sentenceReading(item,en)} reader={reader}/>}
  </div>
 </div>
}

function SentenceExamples({item,examples,reader}:{item:Item,examples:([string]|Description)[],reader?:SentenceReader}){
 const [current,setCurrent]=useState(0)
 const position=Math.min(reader?.view.index??current,examples.length-1)
 const [en,ko]=examples[position]
 const title=reader?'다른 표현':'묘사 예시'
 const heading=reader?'이렇게도 말해요':'다른 묘사 예시'
 function step(delta:number){
  silence()
  const index=(position+delta+examples.length)%examples.length
  if(reader)reader.change({...reader.view,index,token:''})
  else setCurrent(index)
 }
 return <section className={'scene-examples'+(reader?' variant-examples':'')} aria-label={heading}>
  <div className="spread">
   {reader?<strong>{heading}</strong>:<small>{heading}</small>}
   {examples.length>1&&<div className="row">
    <button type="button" className="icon" aria-label={reader?'이전 표현 보기':'이전 묘사 예시'} onClick={()=>step(-1)}><ChevronLeft size={18}/></button>
    <small>{position+1} / {examples.length}</small>
    <button type="button" className="icon" aria-label={reader?'다음 표현 보기':'다음 묘사 예시'} onClick={()=>step(1)}><ChevronRight size={18}/></button>
   </div>}
  </div>
  <div aria-live="polite" aria-atomic="true"><span lang="en">{en}</span>{ko&&<small>{ko}</small>}</div>
  <CaptionTools item={item} en={en} title={title} reader={reader}/>
 </section>
}

export function Feedback({item,q,a,region,id,panel,dictionary,children}:{children?:ReactNode,panel:ExplanationPanel,item:Item,q:Question,a:Attempt,region:RefObject<HTMLDivElement|null>,id:string,dictionary?:boolean}){
 const {profile,update,bank,progress,changeMeta}=useApp()
 const completed=manuallyCompleted(profile.meta,item)
 const track=progress.tracks.get(a.item+'|'+skillOf[a.type])
 const recommend=suggestEasy(track,a)
 const correct=a.result==='correct',personal=a.result==='self',revealed=a.result==='revealed'
 const meaning=['meaning','choice','listen'].includes(q.type)
 const speech=q.type==='repeat'||q.type==='speak'
 const heardAs=(q.type==='dictate'||speech)&&!correct&&!revealed?matchingHomophone(item,bank,a.answer,speech):undefined
 const otherReading=speech&&heardAs&&!homophones(item,bank).some(i=>i.id===heardAs.id)
 const ambiguousSpeech=speech&&!!heardAs
 const phrase=q.type==='blank'&&!!q.gapLength
 const letter=q.type==='spelling'||q.type==='blank'&&!phrase
 const strict=strictFor(q.type,profile.prefs.strict)
 const options=solutions(item,q)
 const alternative=correct?matchedAlternative(item,q,a.answer):-1
 const comparison=personal&&(q.type==='write'||q.type==='speak')?closestExample(a.answer,options,strict):undefined
 const spelling=(letter||phrase)&&!revealed&&options.length>1?closestExample(a.answer,options,strict,letter):undefined
 const otherExpression=q.type==='spelling'&&spelling&&spelling.example!==item.en&&!item.alt?.includes(spelling.example)
 const acceptedExpression=correct&&otherExpression
 const acceptedSpelling=correct&&q.type==='spelling'&&item.level===2&&normalize(a.answer)!==normalize(item.en)
 const target=acceptedSpelling?a.answer.trim():comparison?.example??spelling?.example??options[0]
 const reference=comparison?.example??(q.type==='blank'&&target!==options[0]?blankPrompt(asWords(item.en),q,target):item.en)
 const diff=correct||revealed||meaning?[]:comparison?.diff??spelling?.diff??alignment(a.answer,target,letter,strict)
 const strictOnly=!correct&&!revealed&&strict&&check(item,q,a.answer)==='correct'
 const mismatch=diff.filter(x=>x.type!=='same')
 const semantic=meaning||correct||revealed?undefined:semanticDifference(a.answer,target)
 const numberChange=semantic==='number'&&!personal&&!strict&&item.level>=3&&q.type!=='blank'&&mismatch.length===1&&mismatch[0].type==='typo'?mismatch[0]:undefined
 const typedAmount=numberChange&&amountLabel(numberChange.from)
 const expectedAmount=numberChange&&amountLabel(numberChange.to)
 const compareAmounts=typedAmount&&expectedAmount&&typedAmount!==expectedAmount
 const highlights=numberChange?diff:comparison?.diff
 const typo=personal&&!ambiguousSpeech&&!strictOnly&&!meaning&&q.type!=='describe'&&mismatch.length===1&&mismatch[0].type==='typo'&&
  mismatch[0].to.length>=4&&alignment(mismatch[0].from,mismatch[0].to,true).filter(d=>d.type!=='same').length===1
 const scene=q.type==='describe'?pictureData(item.picture):undefined
 const descriptions=scene?descriptionExamples(item,a.answer):undefined
 const concepts=q.type==='describe'?imageConcepts(item,a.answer):[]
 const matches=[...new Set(concepts.flatMap(c=>c.found?[c.found]:[]))]
 const change=(rating:Attempt['rating'])=>update(p=>adjust(p,a.id,rating))
 return <div ref={region} id={id} className={'stack feedback'+(panel.open?' reading':'')} role="region" tabIndex={0} aria-label="채점 결과와 해설">
  {children}
  <div className={'result-label '+(panel.open?'visually-hidden ':'')+(personal||revealed?'compare':correct?'correct':'incorrect')} role="status">
   {personal||revealed?<Lightbulb/>:correct?<CircleCheck/>:<CircleX/>}
   {personal?ambiguousSpeech?'인식된 단어를 확인해 보세요':meaning?'뜻을 직접 비교해 보세요':typo?'철자 한 글자가 달라요':'예문과 비교해 보세요':revealed?'정답을 확인했어요':correct?a.hint?'힌트와 함께 맞혔어요!':'정답이에요!':phrase?'표현을 다시 살펴보세요':letter?'철자를 다시 살펴보세요':'한 번 더 연습해 봐요'}
  </div>
  {scene&&<Picture name={item.picture}/>}
  {(!correct||scene||alternative>=0||acceptedExpression)&&!revealed&&<div className="answered"><small>{speech?'인식 결과':'내 답'}</small>
    <div><span lang={meaning?'ko':'en'}><ComparedText text={a.answer} diff={highlights} side="from" strict={strict}/></span>
     {wrongSpelling(a)&&<AnswerMeaning key={a.id} answer={a.answer} bank={bank} enabled={!!dictionary}/>}
     {correct&&descriptions?.translation&&<small>{descriptions.translation}</small>}
    </div>
    {correct&&descriptions?.translation&&<CaptionTools item={item} en={a.answer} title="내 답"/>}
  </div>}
  <div className="solution">
   {scene&&<small>묘사 예시</small>}
   {alternative>=0&&<small>다른 정답 예시</small>}
   {acceptedExpression&&<small>이번 학습의 대표 표현</small>}
   {comparison&&target!==item.en&&<small>내 답과 가장 가까운 등록 예문</small>}
   <div className="spread"><strong lang="en"><ComparedText text={reference} diff={highlights} side="to" strict={strict}/></strong><div className="row"><Listen phrase={reference} ipa={reference===item.en?item.ipa:undefined}/><Save item={item}/></div></div>
   <p>{q.type==='spelling'?spellingPrompt(item):item.ko}</p>
   {compareAmounts?<dl className="amount-comparison" role="group" aria-label="수량 비교">
     <div><dt>내 답</dt><dd lang="en">{typedAmount}</dd></div>
     <div><dt>정답</dt><dd lang="en">{expectedAmount}</dd></div>
   </dl>:semantic&&!personal&&<p className="sub">{semantic==='negative'?'부정 표현에 따라 뜻이 달라져요. 긍정과 부정을 확인해 보세요.':'숫자가 달라요. 수량과 시간을 확인해 보세요.'}</p>}
   {!panel.open&&<SavedFolder item={item}/>}
   {q.type==='blank'&&<p className="accent">빈칸 · <span lang="en">{target}</span></p>}
   {q.type==='blank'&&options.length>1&&<p className="sub">다른 정답 · <span lang="en">{options.filter(answer=>answer!==target).join(' / ')}</span></p>}
   {q.type==='spelling'&&target!==item.en&&!acceptedExpression&&<p className="sub">{correct?'입력한 표기도 맞아요':otherExpression?'내 답과 가까운 정답':'내 답과 가까운 표기'} · <span lang="en">{target}</span></p>}
   {heardAs&&<p className="sub">{otherReading?'뜻에 따라 발음이 달라지는 단어예요. 해설에서 두 발음을 비교해 보세요.':speech?'같은 소리의 다른 단어로 인식됐을 수 있어요.':'소리는 같거나 비슷하지만 뜻이 달라요.'} <span lang="en">{heardAs.en}</span> · {heardAs.ko} / <span lang="en">{item.en}</span> · {item.ko}</p>}
   {comparison&&target!==item.en&&<p className="sub">기본 예문 · <span lang="en">{item.en}</span></p>}
   {strictOnly&&<p className="sub">일반 채점에서는 맞는 답이에요. 엄격하게 채점할 때는 등록된 답의 표기와 문장 부호까지 맞춰 주세요.</p>}
   {typo&&<p className="sub">입력한 ‘{mismatch[0].from}’과 예문의 ‘{mismatch[0].to}’를 비교해 보세요.</p>}
   {concepts.length>0&&<div className="picture-feedback stack tight">
      <strong>그림에서 찾을 수 있는 표현</strong>
      <div className="row">{concepts.map(({label,found})=><span key={label} className={'tag'+(found?' matched':'')}>{found&&<CircleCheck size={14}/>}{found||label}</span>)}</div>
      <small>내가 쓴 핵심어 · {matches.join(', ')||'없음'}</small>
      {!!descriptions?.alternatives.length&&<SentenceExamples key={a.id} item={item} examples={descriptions.alternatives}/>}
   </div>}
   {mismatch.length>0&&!personal&&!compareAmounts&&<div className="diff">
    {letter?<SpellingDifference diff={diff}/>:
     mismatch.map((d,i)=><span key={i} className={d.type}>{d.type==='missing'?'누락 '+d.to:d.type==='extra'?'추가 '+d.from:d.from+' → '+d.to}</span>)}
   </div>}
   {item.tip&&<p className="sub">{item.tip}</p>}
  </div>
  {personal?<div className="stack tight">
    <p className="sub">자동 채점을 보류했어요. 내 선택은 복습 일정에만 반영돼요.</p>
    <div className="chips"><button aria-pressed={a.selfOK===false} onClick={()=>change(1)}>다시 연습</button><button aria-pressed={a.selfOK===true} onClick={()=>change(3)}>{ambiguousSpeech?'맞게 말했어요':'뜻이 맞아요'}</button></div>
    {comparison&&!ambiguousSpeech&&!strictOnly&&!typo&&<LocalComparison key={a.id+'|'+target} reference={target} answer={a.answer}/>}
  </div>:correct&&!a.assessment&&<div className="difficulty">
    <div className="spread wrap">
     {!a.retry&&<small>체감 난이도</small>}
     <div className="chips" role="group" aria-label={a.retry?'암기 상태':'체감 난이도'}>
      {!a.retry&&([2,3,4] as const).map(r=><button key={r} type="button" aria-pressed={a.rating===r} onClick={()=>change(r)}>{labels[r-1]}</button>)}
      <button className="complete-meaning" type="button" aria-pressed={completed}
       onClick={()=>changeMeta(item.id,manualChange(profile.meta[item.id],item,completed?null:4))}>
       <CircleCheck size={15} aria-hidden="true"/>암기 완료
      </button>
     </div>
    </div>
    {completed?<small className="review-date" role="status">이 뜻은 자동 출제에서 뺐어요. 다시 누르거나 단어장에서 ‘자동’을 선택하면 되돌릴 수 있어요.</small>:track&&!a.retry&&<small className="review-date" aria-live="polite" aria-atomic="true">
     {recommend&&<span>빠르게 다시 맞혔어요. ‘쉬움’을 추천해요.</span>}
     다음 복습 · {nextLabel(track.card.due)}
    </small>}
  </div>}
  <Explanation key={a.id} panel={panel} item={item} preferred={Math.max(0,alternative)}/>
 </div>
}
