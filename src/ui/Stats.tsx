import {useState} from 'react'
import { ArrowRight, BookOpen, CheckCircle2,ChevronLeft, ChevronRight, Clock3, Flame, ListChecks, Target, GraduationCap } from 'lucide-react'
import { useApp } from '../app'
import { monthDates,periods,statsFor } from '../domain/report'
import { grades,dateKey, duration,dateFormat } from '../domain/model'
import { summarize } from '../domain/progress'
import { Empty } from './primitives'
import '../styles/stats.css'

function display(n:number|null){return n===null?'기록 없음':n+'%'}
function signed(n:number){return (n>0?'+':'')+n}
export function Stats(){
 const {progress,items,time,profile:p,go,setOverlay}=useApp()
 const [period,setPeriod]=useState(1)
 const [view,setView]=useState(()=>new Date(time))
 const [selected,setSelected]=useState(()=>dateKey(time))
 const today=new Date(time)
 const year=view.getFullYear(),month=view.getMonth()
 const log=progress.all.filter(a=>dateKey(a.time)===selected)
 const day=summarize(log)
 const {summary,prev,days,byDay,seconds,prevSeconds,skillStats,learned,mastered,mastery,streaks,weak,weakGrammar}=statsFor(p,progress,items,Date.now(),period)
 const compare=period!==4&&prev.primary>0
 const diffTime=Math.round((seconds-prevSeconds)/60)
 const cards=[
 {icon:Clock3,name:'학습 시간',value:duration(seconds),note:compare?'이전 대비 '+signed(diffTime)+'분':'학습일 '+days.size+'일'},
 {icon:ListChecks,name:'푼 문제',value:summary.primary+'개',note:compare?'이전 대비 '+signed(summary.primary-prev.primary)+'개':'재도전 '+summary.retry+'회'},
 {icon:Target,name:'최초 정답률',value:display(summary.rate),note:summary.rate!==null&&prev.rate!==null?'이전 대비 '+signed(summary.rate-prev.rate)+'%p':'무힌트 정답 '+summary.correct+'개'},
 {icon:BookOpen,name:'암기율',value:display(mastery),note:learned.length+'개 중 '+mastered+'개 완료'}
 ]
 return <div className="stack loose">
  <div className="chips periods">{periods.map((label,i)=><button key={label} aria-pressed={period===i} onClick={()=>setPeriod(i)}>{label}</button>)}</div>
  <div className="metrics">{cards.map(({icon:Icon,name,value,note})=><article key={name} className="paper">
    <h3><Icon size={18}/>{name}</h3><strong>{value}</strong><small>{note}</small>
  </article>)}</div>
  <div className="report-grid">
   <section className="paper pad stack">
    <h2>영역별 정답률</h2>
    {skillStats.map(s=><div className="skill" key={s.name}><div className="spread">
      <span>{s.name}{s.eligible>0&&<small> · {s.eligible}문제</small>}</span>
      <strong>{s.delta!==null&&<small>{signed(s.delta)}%p </small>}{display(s.rate)}</strong></div>
      <div className="progress-track"><span style={{width:(s.rate??0)+'%'}}/></div>
    </div>)}
    <div className="info-box"><span>힌트 {summary.hinted}회 · 직접 확인 {summary.manual}회 · 재도전 성공 {summary.fixed}개</span>
     <small>첫 풀이에서 힌트 없이 맞힌 비율이에요. 직접 확인한 답과 재도전은 정답률 계산에서 제외해요.</small></div>
   </section>
   <section className="paper pad stack calendar">
    <div className="spread"><h2>{year}년 {month+1}월</h2><div className="row">
     <button className="icon" onClick={()=>setView(new Date(year,month-1,1))} aria-label="이전 달"><ChevronLeft size={19}/></button>
     <button className="icon" disabled={year===today.getFullYear()&&month===today.getMonth()} onClick={()=>setView(new Date(year,month+1,1))} aria-label="다음 달"><ChevronRight size={19}/></button>
    </div></div>
    <div className="month-grid">{[...'월화수목금토일'].map(d=><small key={d}>{d}</small>)}
    {monthDates(view).map((d,i)=>{
     if(!d)return <span key={'blank'+i}/>
     const k=dateKey(d)
     return <button key={k} aria-label={dateFormat(d)+(progress.days.has(k)?' 학습함':'')} disabled={k>dateKey(time)} aria-pressed={selected===k} className={progress.days.has(k)?'learned':''} onClick={()=>setSelected(k)}>{d.getDate()}</button>
    })}</div>
    <div className="spread sub"><span>{dateFormat(new Date(selected+'T12:00'))}</span><strong>{duration(byDay[selected]??0)} · {day.primary}문제</strong></div>
    <div className="spread streak-row"><span className="row"><Flame fill="#ff9758" color="#ff9758" size={20}/>{streaks.current}일 연속</span><small>최고 기록 {streaks.best}일</small></div>
   </section>
   <div className="paper pad stack">
    <div className="spread wrap"><h2>집중할 표현</h2><button className="text-action accent" onClick={()=>go('review','weak')}>취약 영역 <ArrowRight size={15}/></button></div>
    {weak.length?<><div>{weak.slice(0,5).map(t=>{
     const item=items.get(t.item)
     return item&&<button className="link-row" key={t.item+t.skill} onClick={()=>setOverlay({type:'detail',item})}><span lang="en">{item.en}</span><small>{t.errors.length}회 오답</small></button>
    })}</div>{weakGrammar.size>0&&<p className="sub">복습할 문법 · {[...weakGrammar].join(', ')}</p>}</>:
     <Empty icon={<CheckCircle2/>} title="이 기간에는 남은 오답이 없어요" note="문제를 풀면 자주 틀린 표현부터 보여드릴게요."/>}
   </div>
   <div className="paper pad stack">
    <h2>어휘 실력</h2>
    <div className="grade-level"><GraduationCap size={34}/><strong>{p.prefs.assessed===null?'진단 전':grades[p.prefs.assessed]}</strong></div>
    <p className="sub">{p.prefs.assessedAt?dateFormat(p.prefs.assessedAt)+'에 측정한 ':''}어휘 문제에 기반한 CEFR 참고 등급이에요. 말하기나 듣기 실력은 포함하지 않아요.</p>
    <button className="secondary" onClick={()=>setOverlay({type:'diagnosis'})}>{p.prefs.assessed===null?'실력 진단하기':'다시 진단하기'}</button>
   </div>
  </div>
 </div>
}
