import {onBridge,markBridge} from '../domain/courseRecords'
import {CopyDetails} from '../beta/Details'
import {betaBuild} from '../beta/edition'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { ArrowDown, ArrowUp, ArrowRight, HelpCircle, Lightbulb, Play, Volume2, X, Undo2, Check, Pause, CircleCheck, Keyboard, Turtle, BookOpen } from 'lucide-react'
import {useApp,useStudyTimer} from '../app'
import {elapsedByDay} from '../domain/activity'
import {edit,askedItem,submit,next,recordsFor,finish} from '../domain/session'
import {summarize,independent} from '../domain/progress'
import {uid,grades,gradeLabels,type Session,taskLabel,type Item,taskPrompt,type Question} from '../domain/model'
import {blankPrompt} from '../domain/blank'
import {issuedPersonal} from '../domain/personal'
import {asWords} from '../domain/grade'
import {hintsFor} from '../domain/hints'
import {spellingPrompt} from '../domain/p02'
import {recordedItem} from '../domain/senses'
import {manuallyCompleted} from '../domain/manualMastery'
import {needsMic} from '../domain/taskSupport'
import {question,useable} from '../domain/plan'
import {previewNotice} from '../domain/validation'
import {dictationCue,pronunciationExample} from '../domain/catalog'
import {say,silence,SpeechInterrupted} from '../voice'
import {Dialog,Empty,Listen} from './primitives'
import {ExampleText,Feedback} from './Feedback'
import {Speak} from './Speak'
import {legacyScene,pictureData} from '../content/scenes'
import {Picture} from './Picture'
import {useExplanation,useStudyBack} from './useExplanation'
import {watchAnswerViewport} from './answerViewport'
import {PromotionDialog,PromotionNotice,PromotionResult} from './PromotionCard'
import {promotionFor,type Promotion} from '../domain/promotion'

function FeedbackScroll({region,id}:{region:RefObject<HTMLDivElement|null>,id:string}){
 const [direction,setDirection]=useState<'down'|'up'|null>(null)
 useEffect(()=>{
  const box=region.current
  if(!box)return
  const measure=()=>{
   const end=box.scrollHeight-box.clientHeight
   setDirection(end<3?null:end-box.scrollTop<3?'up':'down')
  }
  measure()
  // The region can stay the same size when a word list or explanation opens inside it.
  const resize=new ResizeObserver(measure)
  resize.observe(box)
  for(const child of box.children)resize.observe(child)
  box.addEventListener('scroll',measure,{passive:true})
  return ()=>{resize.disconnect();box.removeEventListener('scroll',measure)}
 },[region])
 if(!direction)return null
 const more=direction==='down'
 function move(){
  const box=region.current
  if(!box)return
  const overlap=Math.min(52,box.clientHeight*.2)
  box.scrollTo({top:more?box.scrollTop+box.clientHeight-overlap:0,
   behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 return <button type="button" className="minor feedback-scroll" aria-controls={id} onClick={move}
   aria-label={more?'채점 결과 더 보기':'채점 결과 맨 위로'}>
   {more?<ArrowDown size={17}/>:<ArrowUp size={17}/>}<span>{more?'더 보기':'맨 위로'}</span>
 </button>
}

export function Study(){
 const {profile,route,items,go}=useApp()
 const s=Object.hasOwn(profile.sessions,route.id)?profile.sessions[route.id]:undefined
 if(!s)return <Missing/>
 if(s.finished)return <Results/>
 const q=s.queue[s.cursor],item=items.get(q.item)??issuedPersonal(q,profile.meta[q.item])
 if(!item)return <div className="center paper stack"><p>저장된 학습 자료를 찾지 못했어요.</p><button className="primary" onClick={()=>go('home')}>홈으로</button></div>
 const active=q.type==='describe'&&!pictureData(item.picture)?{...item,picture:legacyScene(item.id)}:item
 return <Exercise key={q.id+q.type} item={askedItem(active,q)} s={s} q={q}/>
}
function Missing(){
 const {go}=useApp()
 return <div className="center paper"><Empty icon={<BookOpen/>} title="학습 기록을 찾지 못했어요" note="이 기기에서 새로운 학습을 시작해 보세요."><button className="primary" onClick={()=>go('home')}>홈으로</button></Empty></div>
}
function Exercise({s,item,q}:{s:Session,item:Item,q:Question}){
 const {profile:p,progress,update,go,bank,overlay,saveError,flush,retrySave,temporary,tick}=useApp()
 const {prefs}=p
 const [audioError,setAudioError]=useState<'interrupted'|'blocked'|null>(null)
 const composing=useRef(false)
 const [heard,setHeard]=useState(false)
 const [capturing,setCapturing]=useState(false)
 const [playing,setPlaying]=useState(false)
 const [inExample,setInExample]=useState(false)
 const playback=useRef(0)
 const [modal,setModal]=useState<'exit'|'help'|null>(null)
 const [offer,setOffer]=useState<Promotion>()
 const [leaving,setLeaving]=useState(false)
 const [hintPanel,setHintPanel]=useState(false)
 const askToExit=useCallback(()=>{silence();setModal('exit')},[])
 useStudyBack(askToExit)
 const options=useRef<HTMLDivElement>(null)
 const submitButton=useRef<HTMLButtonElement>(null)
 const touchPress=useRef(false)
 const submittedAt=useRef(-Infinity)
 // Exercise is keyed by question. A restored result must not celebrate again.
 const [submittedHere,setSubmittedHere]=useState(false)
 const region=useRef<HTMLDivElement>(null)
 const feedbackId=useId()
 const textarea=useRef<HTMLTextAreaElement>(null)
 const spelling=q.type==='spelling'
 const promptId=useId()
 const choice=q.type==='choice'||q.type==='listen'
 const listening=q.type==='dictate'||q.type==='listen'
 const sample=listening?pronunciationExample(item):undefined
 const spoken=q.type==='speak'||q.type==='repeat'
 const soundCue=q.type==='dictate'&&heard?(q.cue&&!/[a-z]/i.test(q.cue)?q.cue:dictationCue(item,bank)):undefined
 const visible=['choice','meaning','repeat'].includes(q.type)
 const assessment=s.mode==='test'
 const a=s.submitted?p.attempts[s.submitted]:undefined
 // Authorize only a new answer for which this prompt showed the disclosure.
 // Resuming an old result must not upload a historical answer.
 const [dictionary]=useState(()=>spelling&&!assessment&&!a&&!item.id.startsWith('user-')&&globalThis.daylingAccess?.status().dictionary===true)
 const missingPicture=q.type==='describe'&&!a&&!pictureData(item.picture)
 const reviewing=!!a&&!assessment
 const panel=useExplanation(reviewing?a.id:undefined)
 const paused=()=>panel.open?panel.toggle():askToExit()
 useEffect(()=>{
  if(!reviewing&&textarea.current)return watchAnswerViewport(textarea.current)
 },[reviewing])
 const words=asWords(item.en)
 const ready=!capturing&&!missingPicture&&(!listening||heard)&&(q.type==='order'?s.order.length===words.length:!!s.draft.trim())
 const canSubmit=a?(a.result!=='self'||a.selfOK!==undefined):ready
 const idx=s.queue.slice(0,s.cursor).filter(v=>!v.retry).length
 const total=s.criteria?.remainingTotal??s.total
 const count=idx+(q.retry?0:1)
 const save=(patch:Partial<Session>)=>update(v=>edit(v,s.id,patch))
 const draft=(draft:string)=>save({draft})
 function choose(index:number,keyboard=false){
  draft(q.choices[index])
  if(keyboard){
    options.current?.children[index]?.scrollIntoView({block:'nearest'})
  }
  if(ready)submitButton.current?.focus({preventScroll:true})
 }
 // The first choice enables the submit button only after React commits the draft.
 useLayoutEffect(()=>{
  if(ready&&choice&&!a&&!modal&&!overlay)submitButton.current?.focus({preventScroll:true})
 },[ready,choice,s.draft])
 // Until the first listen is complete the answer is locked. Credit only
 // actual audio, including a partial play, not a fetch or blocked autoplay.
 // Later replays already overlap the ordinary exercise clock.
 const awaitingAudio=listening&&!a&&!heard
 const play=(speed=1,example=inExample)=>{
  const request=++playback.current
  setAudioError(null)
  setPlaying(true)
  const useExample=example&&sample&&!a
  say(useExample?sample:item.en,prefs,{
    speed,ipa:useExample?undefined:item.ipa,
    elapsed:awaitingAudio?ms=>tick(elapsedByDay(ms),{session:s.id,question:q.id}):undefined
  }).then(completed=>{
    if(!useExample&&completed&&playback.current===request)setHeard(true)
  }).catch(error=>{
    if(playback.current===request)setAudioError(error instanceof SpeechInterrupted?'interrupted':'blocked')
  }).finally(()=>{
    if(playback.current===request)setPlaying(false)
  })
 }
 const flushTime=useStudyTimer(!modal&&!overlay&&!missingPicture&&!awaitingAudio,s.id,a?undefined:q.id)
 const fallback=()=>{
  flushTime()
  silence()
  const type=q.type==='listen'?'choice':item.level<3?'spelling':'write'
  // An audio failure must not redraw a different set of answer choices.
  const replacement:Question=q.type==='listen'?{...q,id:uid(),type}:question(item,type,bank,q.retry)
  if(onBridge(q))markBridge(replacement)
  const queue=s.queue.map(x=>x.id===q.id?{...replacement,backup:q.type,practiceCompleted:q.practiceCompleted}:x)
  // A final transcript is the learner's own answer. Keep it editable on
  // fallback without revealing the prompt or charging a failed attempt.
  save({queue,draft:missingPicture||spoken?s.draft:'',order:[],activeSeconds:0})
 }
 const confirm=(reveal=false)=>{
   if(composing.current||missingPicture)return
   if(a) {
    if(!canSubmit||offer)return
    flushTime()
    const course=promotionFor(bank,progress,item.level,prefs.assessed,prefs.config.grade)
    if(!assessment&&!course.deferred&&course.canAdvance&&course.current.eligibleAt?.id===a.id){
     silence()
     setOffer(course)
     return
    }
    update(v=>next(v,s.id,a.id,bank))
   }else if(ready||reveal){
    submittedAt.current=performance.now()
    setSubmittedHere(true)
    flushTime()
    update(v=>submit(v,s.id,q.id,item,reveal,Date.now(),bank))
    setHintPanel(false)
   }
   window.scrollTo(0,0)
 }
 function pressPrimary(event:MouseEvent<HTMLButtonElement>){
   // A touch double tap may produce two independent click events. Desktop
   // double clicks report a click count. Keep deliberate keyboard use instant.
   const repeated=touchPress.current||event.detail>1
   touchPress.current=false
   if(a&&event.detail!==0&&repeated&&performance.now()-submittedAt.current<350)return
   confirm()
 }
 useEffect(()=>{
  if(!a&&!assessment&&(listening||visible&&prefs.playQuestion))play()
  if(a&&!assessment&&prefs.playAnswer&&!panel.open)play()
  if((a||choice)&&!panel.open)submitButton.current?.focus({preventScroll:true})
  if(!a&&!choice&&matchMedia('(pointer:fine)').matches)textarea.current?.focus()
  return ()=>silence()
 },[a?.id])
 useEffect(()=>{
  if(assessment&&a)update(v=>next(v,s.id,a.id,bank))
 },[assessment,a?.id])
 // Register the shortcut before the first frame of each new question.
 useLayoutEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{
    if(betaBuild&&document.getElementById('root')?.inert||modal||overlay||composing.current||e.isComposing||e.keyCode===229||document.querySelector('dialog[open]'))return
    const typing=e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement
    if(e.repeat){
     if(e.key==='Enter'&&!e.shiftKey&&(typing||e.target===submitButton.current))e.preventDefault()
     return
    }
    if(e.key==='Escape'){e.preventDefault();paused();return}
    if(!typing&&!a&&choice&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&/^[1-4]$/.test(e.key)){
      e.preventDefault()
      choose(Number(e.key)-1,true)
    }
    if(e.key==='Enter'&&!e.shiftKey&&!(e.target instanceof HTMLButtonElement&&e.target!==submitButton.current)){
     e.preventDefault()
     confirm()
    }
    if(e.altKey&&e.code==='KeyP'&&(visible||listening||a)&&!assessment){e.preventDefault();play()}
    if(e.altKey&&e.code==='KeyH'&&!a&&!assessment){e.preventDefault();setHintPanel(!hintPanel)}
  }
  window.addEventListener('keydown',onKey)
  return ()=>window.removeEventListener('keydown',onKey)
 })
 async function saveAndExit(button:HTMLButtonElement){
  if(leaving)return
  if(temporary){go('home');return}
  setLeaving(true)
  try{
   await (saveError?retrySave():flush())
   if(button.isConnected)go('home')
  }catch{
   // The global storage alert now offers retry and a backup of the live draft.
   setModal(null)
  }finally{setLeaving(false)}
 }
 const end=()=>{flushTime();update(v=>finish(v,s.id));setModal(null);go('result',s.id)}
 return <main className="study-shell">
   <header className="study-nav">
    <button className="icon" onClick={event=>{event.currentTarget.focus({preventScroll:true});paused()}} aria-label={panel.open?'문제로 돌아가기':'학습 나가기'}><X/></button>
    <div className="progress-track" role="progressbar" aria-label="학습 진행도" aria-valuenow={Math.round((idx+Number(!!a&&!q.retry))/total*100)}><span style={{width:((idx+Number(!!a&&!q.retry))/total*100)+'%'}}/></div>
    <strong>{count}{s.mode!=='endless'&&<small> / {total}</small>}</strong>
    <button className="icon" onClick={()=>{silence();setModal('help')}} aria-label="단축키 도움말"><HelpCircle size={21}/></button>
   </header>
   <article className="exercise paper" onPointerDownCapture={e=>{
    if(!submitButton.current?.contains(e.target as Node))submittedAt.current=-Infinity
   }}>
    <div className="badges">{(!spelling||a||!!q.retry)&&<span className="tag">{assessment?'어휘 진단':q.retry===1?'다시 연습':q.retry===2?'마무리 복습':'Lv. '+item.level}</span>}
    <span>{taskLabel(q.type)}</span>{q.backup&&<span>대체 문제</span>}
     {reviewing&&<FeedbackScroll region={region} id={feedbackId}/>}
    </div>
    {reviewing?<Feedback q={q} item={item} a={a!} region={region} id={feedbackId} panel={panel} dictionary={dictionary}>
     {submittedHere&&<PromotionNotice level={item.level} answer={a!.id}/>}
    </Feedback>:missingPicture?<div className="stack">
     <h1>이 문제의 그림을 찾지 못했어요</h1>
     <p className="sub">그림 문제는 채점하지 않아요. 같은 표현을 글로 연습하거나 여기서 나갈 수 있어요.</p>
     {s.draft&&<div><small>작성 중인 답</small><p lang="en">{s.draft}</p></div>}
     <button className="secondary" disabled={leaving} onClick={event=>void saveAndExit(event.currentTarget)}>{leaving?'저장 중…':'채점 없이 나가기'}</button>
    </div>:<>
     {spelling?<h1 className="prompt spelling-prompt" id={promptId}>{spellingPrompt(item)}</h1>:
      <h1>{q.type==='blank'&&q.gapLength?'빈칸에 들어갈 표현을 쓰세요':sample&&q.type==='dictate'?'들린 단어 하나를 쓰세요':taskPrompt[q.type]}</h1>}
     {sample&&<div className="listening-range" role="group" aria-label="듣기 범위">
       <button type="button" aria-label="단어로 듣기" aria-pressed={!inExample} onClick={()=>{setInExample(false);play(1,false)}}>단어</button>
       <button type="button" aria-label="예문으로 듣기" aria-pressed={inExample} disabled={!heard} onClick={()=>{setInExample(true);play(1,true)}}>예문</button>
     </div>}
     {listening?<div className="audio-prompt center-row"><button className="speak" aria-label={playing?'재생 중지':'다시 듣기'} onClick={()=>playing?silence():play()}>{playing?<Pause/>:<Volume2 size={32}/>}</button><button className="icon slow" onClick={()=>play(.65)} aria-label="느리게 듣기"><Turtle/></button></div>:
      spelling?null:q.type==='describe'?<Picture name={item.picture}/>:<div className="prompt">
       {visible?<div className="center-row"><span lang="en">{item.en}</span>{!assessment&&<Listen phrase={item.en} ipa={item.ipa}/>}</div>:q.type==='blank'?<>
       <div lang="en">{blankPrompt(words,q,'______')}</div><p>{item.ko}</p></>:<p>{item.ko}</p>}
      </div>}
     {soundCue&&<div className="context-clue" role="status"><small>{sample?'받아쓸 단어의 뜻':'같은 소리 구분'} · {soundCue}</small></div>}
     {!spelling&&item.level<=2&&(item.senses||item.context||q.cue)&&q.type!=='dictate'&&<div className="context-clue">
       <small>{[item.pos,item.context||item.topic,q.cue].filter(Boolean).join(' · ')}</small>
       {visible&&item.example&&<ExampleText item={item}/>}
      </div>}
     {audioError&&<p role="status" className="sub">{audioError==='interrupted'?'재생이 중단됐어요. 듣기 버튼을 눌러 다시 들어 보세요.':listening?'음성을 재생하지 못했어요. 다시 시도하거나 입력 문제로 바꿔 주세요.':'음성을 재생하지 못했어요. 듣기 버튼을 눌러 다시 시도할 수 있어요.'}</p>}
     {choice?<div ref={options} className={'choices'+(item.level>=5?' long':'')}>{q.choices.map((option,i)=><button key={option} aria-pressed={s.draft===option} onClick={()=>choose(i)}><span>{i+1}{s.draft===option&&<Check size={14} aria-hidden/>}</span>{option}</button>)}</div>:
      q.type==='order'?<div className="sorter">
       <div className="drop-zone" aria-label="완성 중인 문장">{s.order.length===0?<span className="sub">아래 단어를 선택해 문장을 완성하세요.</span>:
        s.order.map(i=><button key={i} onClick={()=>save({order:s.order.filter(x=>x!==i)})}>{words[i]}</button>)}</div>
       <div className="word-pool">{q.words.map(i=><button key={i} disabled={s.order.includes(i)} onClick={()=>save({order:[...s.order,i]})}>{words[i]}</button>)}
       <button className="undo" onClick={()=>save({order:[]})} aria-label="다시 배열하기"><Undo2 size={17}/></button></div>
      </div>:spoken?<Speak paused={!!modal||!!overlay} answer={s.draft} record={draft} fallback={fallback} onCapture={setCapturing}/>:<textarea rows={item.level>5?4:2} ref={textarea} enterKeyHint="done" className="answer" spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" lang={q.type==='meaning'?'ko':'en'} aria-label="내 답" maxLength={3000} value={s.draft} onChange={e=>draft(e.target.value)}
       aria-describedby={spelling?promptId:undefined}
       onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false}} onBlur={()=>{composing.current=false}}
       placeholder={q.type==='meaning'?'뜻을 입력하세요':'영어로 입력하세요'}/>}
     {!spoken&&!choice&&q.type!=='meaning'&&/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(s.draft)&&<small className="sub" role="status">영어로 답하는 문제예요. 키보드의 한/영 또는 지구본 버튼으로 바꿀 수 있어요.</small>}
     {dictionary&&<small className="sub">내장 사전에 없는 짧은 영어 오답은 Microsoft 사전으로 자동 전송해요. 개인정보는 입력하지 마세요.</small>}
     {listening&&<button className="text-action" onClick={fallback}><Keyboard size={18}/> 입력 문제로 바꾸기</button>}
     {!assessment&&(!listening||heard)&&<Hints s={s} item={item} q={soundCue?{...q,cue:soundCue}:q} expanded={hintPanel} setExpanded={setHintPanel} reveal={()=>confirm(true)}/>}
    </>}
    <footer className="study-footer">
     <div className="submit-actions">
      {missingPicture?<button className="primary" disabled={leaving} onClick={fallback}><Keyboard size={18}/> 입력 문제로 바꾸기</button>:
      <button className="primary" ref={submitButton} disabled={!canSubmit}
       onPointerDown={e=>{touchPress.current=e.pointerType==='touch'||e.pointerType==='pen'}}
       onClick={pressPrimary}>{a?'다음':'확인'} <ArrowRight size={19}/></button>}
     </div>
     {!assessment&&!missingPicture&&<small className="shortcut"><kbd>Enter</kbd> 키로 {a?'다음 문제':'제출'}</small>}
    </footer>
   </article>
   {s.mode==='endless'&&<button onClick={end} className="text-action">학습 끝내고 결과 보기</button>}
   {offer&&a&&<PromotionDialog course={offer} finish={()=>{
    setOffer(undefined)
    update(v=>next(v,s.id,a.id,bank))
    window.scrollTo(0,0)
   }}/>}
   {modal==='exit'&&<Dialog title="학습을 잠시 멈출까요?" close={()=>setModal(null)} busy={leaving}><div className="stack">
    <p>{temporary?'이 창에서만 이어갈 수 있어요. 창을 닫거나 새로고침하면 기록이 사라져요.':saveError?'이 기기에 저장하지 못했어요. 저장 공간을 확보한 뒤 다시 시도해 주세요.':'현재 문제와 작성 중인 답까지 저장해 두고 홈에서 이어갈 수 있어요.'}</p>
    <button className="primary" disabled={leaving} onClick={()=>setModal(null)}><Play size={16}/> 계속 학습하기</button>
    <button className="secondary" disabled={leaving} onClick={event=>void saveAndExit(event.currentTarget)}>{leaving?'저장 중…':temporary?'이 창에서 이어가기':'저장하고 나가기'}</button>
    {betaBuild&&<CopyDetails item={item} type={q.type}/>}
    <button className="text-action" disabled={leaving} onClick={end}>{assessment?'진단 종료하기':'여기까지 학습하고 결과 보기'}</button>
   </div></Dialog>}
   {modal==='help'&&<Dialog title="키보드 단축키" close={()=>setModal(null)}><div className="stack">{[['답 확인 · 다음','Enter'],['보기 선택','1 – 4'],['음성 다시 듣기','Alt + P'],['힌트 열기','Alt + H'],['학습 나가기','Esc']].map(([a,b])=><div key={b} className="spread">{a}<kbd>{b}</kbd></div>)}<p className="sub">진단 중에는 힌트와 음성을 사용할 수 없어요.</p></div></Dialog>}
 </main>
}
// Size the control for either label, including at large text sizes. An
// audio completion must never move “정답 보기” under a tap aimed at a hint.
function hintLabel(active:boolean,idle:string,changed:string){
 return <span className="hint-label" data-alternate={active?idle:changed}><span>{active?changed:idle}</span></span>
}
function Hints({s,item,q,expanded,setExpanded,reveal}:{s:Session,item:Item,q:Question,expanded:boolean,setExpanded:(open:boolean)=>void,reveal:()=>void}){
 const {update,profile:p}=useApp()
 const hint=hintsFor(item,q)
 const [audio,setAudio]=useState<'idle'|'playing'|'blocked'|'interrupted'>('idle')
 const more=s.hints.filter(v=>v==='글자').length
 const words=s.hints.filter(v=>v==='단어').length
 const has=(k:string)=>s.hints.includes(k)
 function useHint(key:string){
   update(v=>{
    const current=v.sessions[s.id]
    if(!current||current.submitted||current.queue[current.cursor]?.id!==q.id)return v
    return edit(v,s.id,{hints:[...current.hints,key]})
   })
 }
 function playHint(){
  if(audio==='playing'){silence();setAudio('idle');return}
  setAudio('playing')
  let counted=false
  const heard=()=>{
   if(!counted){counted=true;useHint('음성')}
  }
  // Some engines skip the start callback and only report elapsed time on end.
  void say(item.en,p.prefs,{ipa:item.ipa,boundary:heard}).then(completed=>{
   if(completed)heard()
   setAudio('idle')
  }).catch(()=>setAudio(counted?'interrupted':'blocked'))
 }
 return <div className="hint-box">
  <button className="text-action" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}><Lightbulb size={17}/> {expanded?'힌트 닫기':'힌트 보기'}{s.hints.length>0&&' · 사용함'}</button>
  {expanded&&<div className="stack tight"><div className="chips">
    {!!hint.letters.length&&<button onClick={()=>useHint('글자')} disabled={more>=hint.letters.length}>{hintLabel(more>0,'첫 글자','다음 글자')}</button>}
    {!!hint.length&&<button onClick={()=>useHint('길이')} disabled={has('길이')}>글자 수</button>}
    {!!hint.words.length&&<button onClick={()=>useHint('단어')} disabled={words>=hint.words.length}>단어 공개</button>}
    {hint.audio&&<button onClick={playHint}>{hintLabel(audio==='playing','발음 듣기','힌트 재생 중지')}</button>}
    {hint.meaning&&<button onClick={()=>useHint('뜻')} disabled={has('뜻')}>일부 뜻</button>}
    {hint.grammar&&<button onClick={()=>useHint('문법')} disabled={has('문법')}>문법</button>}
    {hint.example&&<button onClick={()=>useHint('예문')} disabled={has('예문')}>예문</button>}
    {hint.tip&&<button onClick={()=>useHint('팁')} disabled={has('팁')}>학습 팁</button>}
    <button onClick={reveal}>정답 보기</button>
   </div>
   {audio==='blocked'&&<small role="status">소리를 재생하지 못해 힌트 사용으로 기록하지 않았어요. 다시 눌러 보세요.</small>}
   {audio==='interrupted'&&<small role="status">재생이 중간에 끊겼어요. 다시 들을 수 있어요.</small>}
   {!!more&&!!hint.letters.length&&<p>{hint.letters[Math.min(more,hint.letters.length)-1]}…</p>}{has('길이')&&!!hint.length&&<p>{q.type!=='spelling'&&'공백 포함 '}{hint.length}글자</p>}
   {!!words&&!!hint.words.length&&<p>{hint.words.slice(0,words).join(' ')}…</p>}
   {has('뜻')&&hint.meaning&&<p>{hint.meaning}</p>}
   {has('문법')&&hint.grammar&&<p>{hint.grammar}</p>}
   {has('예문')&&hint.example&&<p lang="en">{hint.example===item.example?<ExampleText item={item}/>:hint.example}</p>}{has('팁')&&hint.tip&&<p>{hint.tip}</p>}
   <small>힌트 사용과 정답 공개는 복습 일정에 반영돼요.</small>
  </div>}
 </div>
}
function AssessmentResult({s,log}:{s:Session,log:ReturnType<typeof recordsFor>}){
 const {profile:{prefs},changePrefs,go}=useApp()
 const done=log.length>=s.total
 const previous=prefs.assessed
 const manual=prefs.config.grade
 const current=done&&previous===s.estimate&&prefs.assessedAt===s.finished
 function recommend(){
   changePrefs({config:{...prefs.config,grade:null,allGrades:false,access:'verified'}})
   go('learn')
 }
 return <>
  <strong className="score">{done?grades[s.estimate]:previous===null?'미완료':grades[previous]+' 유지'}</strong>
  {done&&<p>{gradeLabels[s.estimate]} 어휘 · {log.length}문제 중 {log.filter(independent).length}개 정답</p>}
  {!done&&<p>{s.total}문제 중 {log.length}문제를 풀었어요. {previous===null?'모두 풀어야 어휘 수준을 확인할 수 있어요.':'이전에 완료한 진단 결과를 유지해요.'}</p>}
  {done&&<p className="sub">단어 이해만 측정한 참고 등급이에요. 듣기와 말하기 실력은 평가하지 않았어요.</p>}
  {current&&(manual===null?<p className="sub">자동 추천에 이 결과를 사용할게요.</p>:<div className="stack tight">
    <small>직접 선택한 시작 등급은 {grades[manual]}입니다. 자동 추천을 켜면 이번 진단 결과를 시작점으로 삼아요. 단계별 승급 기록은 유지돼요.</small>
    <button className="secondary" onClick={recommend}>진단 결과로 자동 추천 받기</button>
  </div>)}
 </>
}

export function Results(){
 const {route,profile:p,go,items,start}=useApp()
 const s=Object.hasOwn(p.sessions,route.id)?p.sessions[route.id]:undefined
 if(!s)return <Missing/>
 const log=recordsFor(p,s.id)
 const stats=summarize(log)
 const test=s.mode==='test'
 const missed=stats.unresolved.flatMap(a=>{
   const base=items.get(a.item)
   const item=base&&recordedItem(base,a.sense)
   if(needsMic(a.type)&&!s.types.some(needsMic))return []
   return item&&!manuallyCompleted(p.meta,item)&&useable(item,a.type)?[{item,type:a.type}]:[]
 })
 const notice=previewNotice(missed)
 return <main className="study-shell">
   <section className="exercise paper results stack">
    <CircleCheck size={52}/>
    <h1>{test?log.length>=s.total?'진단을 마쳤어요':'진단을 종료했어요':'학습을 마쳤어요!'}</h1>
    {test?<AssessmentResult s={s} log={log}/>:<>
      <PromotionResult session={s}/>
      <p className="sub">첫 시도 정답률</p>
      <strong className="score">{stats.rate===null?'기록 없음':stats.rate+'%'}</strong>
      <div className="score-grid">{[['무힌트 정답',stats.correct+' / '+stats.eligible],['힌트 사용',stats.hinted],['직접 확인',stats.manual],['재도전 성공',stats.fixed],['미해결',stats.unresolved.length]].map(([k,v])=><span key={k}>{k}<strong>{v}</strong></span>)}</div>
      {notice&&<small id="result-notice" className="scope-notice">{notice}</small>}
      {missed.length>0&&<button className="secondary" aria-describedby={notice?'result-notice':undefined} onClick={()=>start('미해결 복습',missed)}>미해결 {missed.length}문제 연습하기</button>}
    </>}
    <div className="actions"><button className="minor" onClick={()=>go('home')}>홈으로</button><button className="primary" onClick={()=>go('learn')}>다음 학습 <ArrowRight size={17}/></button></div>
   </section>
 </main>
}
