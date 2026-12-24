import { useMemo } from 'react'
import { ArrowRight,CalendarDays, Check, ChevronRight, Clock3, Flame, ListChecks, Pencil, Play, Sparkles, BookOpen, Quote, CircleCheck } from 'lucide-react'
import { useApp } from '../app'
import { type Task, dateKey, shift,levels,duration,grades,gradeLabels, type Item } from '../domain/model'
import {recordedItem} from '../domain/senses'
import {reviewQuestion} from '../domain/replay'
import { plan,suggested,filterItems,useable } from '../domain/plan'
import { dailyTime,streak } from '../domain/progress'
import { todaysPhrase } from '../content/bank'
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
 const current=active[0]
 const phrase=todaysPhrase(new Date(time))
 const level=prefs.config.level
 const grade=prefs.config.grade??prefs.assessed??1
 const goal=prefs.goal
 const now=new Date(time)
 const seconds=dailyTime(p.seconds)
 const elapsed=seconds[dateKey(time)]??0
 const percent=Math.min(100,elapsed/(goal*60)*100)
 const done=progress.all.filter(a=>dateKey(a.time)===dateKey(time)&&!a.retry).length
 const week=Array.from({length:7},(_,i)=>shift(now,i-(now.getDay()+6)%7))
 const {current:days}=streak(progress.days,time)
 const due=progress.due(time).filter(t=>items.has(t.item))
 const rec=useMemo(()=>{
  const types=suggested(level)
  const pool=filterItems(bank,{...prefs.config,types,topic:'',query:''}).filter(i=>!i.id.startsWith('user-'))
  return plan({pool,progress,types,grade,meta:p.meta,ratio:prefs.config.review,size:10,recommended:prefs.config.grade===null,now:time,scope:{grade:prefs.config.grade,topic:'',query:''}})
 },[progress,bank,level,p.meta,grade,prefs.config.review,prefs.config.grade,due.length])
 const reason=!rec.rows.length?'설정한 수준의 문제가 없어요.':rec.scheduled?
    '복습할 때가 된 표현 '+rec.scheduled+'개를 담았어요.':rec.reviews?
    '새 표현 '+rec.fresh+'개와 복습 '+rec.reviews+'개를 섞었어요.':
    prefs.config.grade!==null?grades[grade]+' 수준의 새 표현이에요.':
    prefs.assessed!==null?'진단 결과 '+grades[grade]+'에 맞춰 골랐어요.':
    level===1?'처음엔 기초 어휘부터 익혀요.':'새 표현으로 문장 감각을 길러요.'
 const completed=current?.queue.slice(0,current.cursor+Number(!!current.submitted)).filter(q=>!q.retry).length??0
 const title=current?.title??(level===1?gradeLabels[grade]+' 단어 익히기':levels[level-1]+' 연습하기')
 function choose(i:number){
   const choice=quick[i]
   const pool=filterItems(bank,{...prefs.config,level:choice.level,types:choice.types,topic:'',query:''}).filter(i=>!i.id.startsWith('user-'))
   const set=plan({pool,progress,types:choice.types,grade,meta:p.meta,ratio:prefs.config.review,size:10,scope:{grade:prefs.config.grade,topic:'',query:''}})
   if(!set.rows.length){notify('선택한 어휘 수준의 문제가 없어요. 학습 화면에서 어휘 수준을 조정해 주세요.');go('learn','settings');return}
   start(choice.title,set.rows)
 }
 function review(){
   const rows=due.filter(t=>useable(items.get(t.item)!,t.last)).slice(0,10).map(t=>{
     const selected=t.attempts.at(-1)!
     return reviewQuestion(p,recordedItem(items.get(t.item)!,selected.sense),selected)
   })
   if(rows.length)start('오늘의 복습',rows)
   else go('review')
 }
 return <div className="dashboard">
   <section className="hero">
     <div className="hero-copy">
      <div className="eyebrow"><Sparkles size={15} fill="currentColor"/>{current?'학습 진행 중':'오늘의 추천'}</div>
      <h2>{title}</h2>
      <div className="hero-meta">{current?<><span>{completed}문제 완료</span><span>{current.mode==='endless'?'무제한':'총 '+current.total+'문제'}</span></>:<>
       <span><BookOpen size={16}/>Lv. {level}</span><span><ListChecks size={17}/>{rec.rows.length}문제</span><span><Clock3 size={15}/>약 {level>5?'10':'5'}분</span></>}</div>
      {!current&&<p className="reason">{reason}</p>}
      <button className="primary start" onClick={()=>current?go('study',current.id):rec.rows.length?start(title,rec.rows):go('learn','settings')}>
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
   <Expression item={phrase}/>
   <section className="goal paper">
     <div className="spread"><h2>오늘의 목표</h2><button className="icon pencil" title="목표 시간 변경" aria-label="목표 시간 변경" onClick={()=>setOverlay({type:'goal'})}><Pencil size={17}/></button></div>
     <button className="dial" onClick={()=>setOverlay({type:'goal'})} aria-label={'학습 시간 '+duration(elapsed)+' / '+goal+'분, 목표 수정'}>
       <svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="71" fill="none" stroke="var(--track)" strokeWidth="11"/>
       <circle cx="80" cy="80" r="71" strokeWidth="11" strokeDasharray={Math.max(percent,.03)+' 100'} pathLength="100" stroke="var(--accent)" fill="none" transform="rotate(-90 80 80)" strokeLinecap="round"/></svg>
       <div><strong>{Math.floor(elapsed/60)}<em>분</em></strong><small>목표 {goal}분</small></div>
     </button>
     <div className="goal-sub"><span><ListChecks size={19}/>푼 문제</span><strong>{done}문제</strong></div>
     <button className="goal-sub" onClick={review}><span><CircleCheck size={18}/>복습할 표현</span><strong>{due.length}개 <ChevronRight size={14}/></strong></button>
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
   <div className="english-line"><button onClick={()=>setOverlay({type:'detail',item})} lang="en">{item.en}</button><Listen phrase={item.en}/></div>
   <p>{item.ko}</p>
 </section>
}
