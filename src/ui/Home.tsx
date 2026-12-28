import { useMemo } from 'react'
import { ArrowRight,CalendarDays, Check, ChevronRight, Clock3, Flame, ListChecks, Pencil, Play, Sparkles, BookOpen, Quote, CircleCheck } from 'lucide-react'
import { useApp, useCourse } from '../app'
import { type Task, dateKey, shift,levels,duration,grades,gradeLabels, type Item } from '../domain/model'
import {recordedItem} from '../domain/senses'
import {manuallyCompleted} from '../domain/manualMastery'
import {previewNotice} from '../domain/validation'
import {reviewQuestion} from '../domain/replay'
import { plan,suggested,filterItems,useable } from '../domain/plan'
import { dailyTime,streak } from '../domain/progress'
import {dailyExpression,studyConfig} from '../domain/recommendation'
import {promotionFor} from '../domain/promotion'
import {needsMic} from '../domain/taskSupport'
import { Listen,Save } from './primitives'
import { QuickArt } from './Artwork'

const quick:{title:string,types:Task[],level:number}[]=[
 {title:'단어 암기',types:['choice','spelling'],level:1},
 {title:'듣기',types:['listen','dictate'],level:1},
 {title:'말하기',types:['repeat','speak'],level:3},
 {title:'영작',types:['order','write'],level:4}
]
export function Home(){
 const {profile:p,go,active,start,bank,items,time,progress,setOverlay,notify}=useApp()
 const {prefs}=p
 const level=prefs.config.level
 const course=useCourse()
 // Keep an older lesson under Learn, but don't let it override a newly
 // chosen grade on Home. Explicit reviews have no course grade.
 const current=active.find(s=>s.criteria?.grade==null||
    s.criteria.grade===course.grade)
 const config=useMemo(()=>studyConfig({...prefs.config,types:suggested(level),manualTypes:false,size:10,topic:'',query:'',
   grade:course.grade,origin:course.start,autoGrade:true},course.grade),[prefs.config,course.grade,course.start,level])
 const grade=config.grade!
 const phrase=dailyExpression(bank,grade,new Date(time),p.meta)
 const goal=prefs.goal
 const now=new Date(time)
 const seconds=dailyTime(p.seconds)
 const elapsed=seconds[dateKey(time)]??0
 const percent=Math.min(100,elapsed/(goal*60)*100)
 const done=progress.all.filter(a=>dateKey(a.time)===dateKey(time)&&!a.retry).length
 const week=Array.from({length:7},(_,i)=>shift(now,i-(now.getDay()+6)%7))
 const {current:days}=streak(progress.days,time)
 const due=progress.due(time).filter(t=>{
  const base=items.get(t.item)
  return base&&!needsMic(t.last)&&!manuallyCompleted(p.meta,recordedItem(base,t.attempts.at(-1)?.sense))
 })
 const rec=useMemo(()=>plan({
  bank,pool:filterItems(bank,config,p.meta),progress,types:config.types,grade,meta:p.meta,ratio:config.review,size:10,
  recommended:true,now:time,scope:config,
 }),[progress,bank,p.meta,grade,config,prefs.config.grade,due.length])
 const gradeSource=course.advanced?grades[grade]+' 승급':course.manual&&course.start!==course.selected?grades[grade]+'부터 시작':
    course.manual?'직접 선택한 '+grades[grade]:
    grade===prefs.assessed?'진단 결과 '+grades[grade]:grades[grade]
 const reason=!rec.rows.length?gradeSource+(course.current.units.size?' · 지금 자동으로 낼 문제가 없어요. 학습에서 조건을 바꿀 수 있어요.':' · 이 단계에서 검증을 마친 문제가 아직 없어요.'):
   rec.rows.length<10?gradeSource+' · 검증된 '+rec.rows.length+'문제만 연습해요.':
   rec.previous?gradeSource+' · 새 표현 '+rec.fresh+'개, 복습 '+(rec.reviews-rec.previous)+'개, 이전 등급 '+rec.previous+'개':
   rec.scheduled?gradeSource+' · 복습할 표현 '+rec.scheduled+'개를 담았어요.':
   rec.reviews?gradeSource+' · 새 표현 '+rec.fresh+'개와 복습 '+rec.reviews+'개예요.':
   gradeSource+' · 검증된 문제로 연습해요.'
 const completed=current?.queue.slice(0,current.cursor+Number(!!current.submitted)).filter(q=>!q.retry).length??0
 const title=current?.title??(level===1?gradeLabels[grade]+' 단어 익히기':levels[level-1]+' 연습하기')
 function choose(i:number){
   const choice=quick[i]
   const grade=promotionFor(bank,progress,choice.level,prefs.assessed,prefs.config.grade).grade
   const criteria={...config,grade,level:choice.level,types:choice.types,manualTypes:true}
   const set=plan({pool:filterItems(bank,criteria,p.meta),progress,types:choice.types,grade,meta:p.meta,ratio:config.review,size:10,scope:criteria})
   if(!set.rows.length){
    notify(grades[grade]+'에서 검증된 '+choice.title+' 문제가 아직 없어요. 다른 단계나 문제 유형을 골라 주세요.')
    go('learn','settings')
    return
   }
   start(choice.title,set.rows,criteria)
 }
 const reviews:ReturnType<typeof reviewQuestion>[]=[]
 for(const track of due){
   const selected=track.attempts.at(-1)!
   const item=recordedItem(items.get(track.item)!,selected.sense)
   if(useable(item,selected.type))reviews.push(reviewQuestion(p,item,selected))
   if(reviews.length===10)break
 }
 const notice=previewNotice(reviews)
 function review(){
   if(!reviews.length||notice)go('review')
   else start('오늘의 복습',reviews)
 }
 return <div className="dashboard">
   <section className="hero">
     <div className="hero-copy">
      <div className="eyebrow"><Sparkles size={15} fill="currentColor"/>{current?'학습 진행 중':'오늘의 추천'}</div>
      <h2>{title}</h2>
      <div className="hero-meta">{current?<><span>{completed}문제 완료</span><span>{current.mode==='endless'?'무제한':'총 '+(current.criteria?.remainingTotal??current.total)+'문제'}</span></>:<>
       <span><BookOpen size={16}/>Lv. {level}</span><span><ListChecks size={17}/>{rec.rows.length}문제</span>{!!rec.rows.length&&<span><Clock3 size={15}/>약 {Math.ceil(rec.rows.length*(level>5?1:.5))}분</span>}</>}</div>
      {!current?<p className="reason">{reason}</p>:(course.manual||course.advanced)&&current.criteria?.grade===grade&&<p className="reason">{gradeSource}</p>}
      <button className="primary start" onClick={()=>current?go('study',current.id):rec.rows.length?start(title,rec.rows,config):go('learn','settings')}>
       <Play size={17} fill="currentColor" strokeWidth={1.4}/>{current?'이어서 학습하기':rec.rows.length?'학습 시작하기':'학습 조건 변경'}
      </button>
     </div>
     <img className="hero-art" src="./study.svg" alt=""/>
   </section>
   <section className="quick">
    <div className="section-heading"><h2>빠른 학습</h2><button className="text-action" onClick={()=>go('learn')}>전체 보기 <ChevronRight size={16}/></button></div>
    <div className="quick-grid">{quick.map((q,i)=><button className="tile paper" key={q.title} onClick={()=>choose(i)}>
      <QuickArt index={i}/><span>{q.title}</span></button>)}</div>
   </section>
   {phrase?<Expression item={phrase}/>:<section className="expression paper stack"><h2>오늘의 표현</h2><p>{grades[grade]}에서 보여 드릴 표현이 아직 없어요.</p><button className="text-action accent" onClick={()=>go('learn')}>학습 자료 선택하기 <ChevronRight size={16}/></button></section>}
   <section className="goal paper">
     <div className="spread"><h2>오늘의 목표</h2><button className="icon pencil" title="목표 시간 변경" aria-label="목표 시간 변경" onClick={()=>setOverlay({type:'goal'})}><Pencil size={17}/></button></div>
     <button className="dial" onClick={()=>setOverlay({type:'goal'})} aria-label={'학습 시간 '+duration(elapsed)+' / '+goal+'분, 목표 수정'}>
       <svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="71" fill="none" stroke="var(--track)" strokeWidth="11"/>
       <circle cx="80" cy="80" r="71" strokeWidth="11" strokeDasharray={Math.max(percent,.03)+' 100'} pathLength="100" stroke="var(--accent)" fill="none" transform="rotate(-90 80 80)" strokeLinecap="round"/></svg>
       <div><strong>{Math.floor(elapsed/60)}<em>분</em></strong><small>목표 {goal}분</small></div>
     </button>
     <div className="goal-sub"><span><ListChecks size={19}/>푼 문제</span><strong>{done}문제</strong></div>
     <button className="goal-sub" onClick={review} aria-describedby={notice?'due-notice':undefined}><span><CircleCheck size={18}/>복습할 표현</span><strong>{due.length}개 <ChevronRight size={14}/></strong></button>
     {notice&&<small id="due-notice">{notice} · 목록에서 선택해요</small>}
   </section>
   <section className="week paper">
    <div className="spread"><h2>이번 주 기록</h2><button className="icon" onClick={()=>go('stats')} aria-label="학습 달력 보기"><CalendarDays size={19}/></button></div>
    <div className="week-row">{week.map((d,i)=>{
     const key=dateKey(d),today=key===dateKey(time),learned=progress.days.has(key)
     return <div key={key} className={(today?'today ':'')+(learned?'checked':'')} title={key+' · '+duration(seconds[key]??0)}><small>{'월화수목금토일'[i]}</small><span>{learned?<Check size={15} strokeWidth={3}/>:d.getDate()}</span></div>
    })}</div>
    <div className="streak"><div className="fire"><Flame size={24} strokeWidth={2} fill="#ff9758" color="#ff9758"/></div><strong>{days}일 연속 학습</strong></div>
    <button className="stats-link" onClick={()=>go('stats')}>학습 통계 보기 <ArrowRight size={16}/></button>
   </section>
 </div>
}
function Expression({item}:{item:Item}){
 const {setOverlay}=useApp()
 return <section className="expression paper">
   <div className="spread"><h2><Quote size={19} fill="currentColor" strokeWidth={2.5}/>오늘의 표현</h2><Save item={item}/></div>
   <div className="english-line"><button onClick={()=>setOverlay({type:'detail',item})} lang="en">{item.en}</button><Listen phrase={item.en} ipa={item.ipa}/></div>
   <p>{item.ko}</p>
 </section>
}
