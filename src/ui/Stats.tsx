import {useListField,useListScroll} from './listView'
import { ArrowRight, BookOpen, CheckCircle2,ChevronLeft, ChevronRight, ChevronDown, Clock3, Flame, ListChecks, Target, GraduationCap } from 'lucide-react'
import { useApp, useCourse } from '../app'
import { monthDates,monthSelection,periods,statsFor } from '../domain/report'
import {manuallyCompleted} from '../domain/manualMastery'
import {needsMic} from '../domain/taskSupport'
import { grades,levels,dateKey,duration,dateFormat,shift,skills,taskLabel,type Attempt } from '../domain/model'
import { summarize } from '../domain/progress'
import {correction} from '../domain/review'
import {previewNotice} from '../domain/validation'
import {reviewQuestion,sourceQuestion} from '../domain/replay'
import { useable } from '../domain/plan'
import { grammarFor } from '../content/grammar'
import { GrammarLink } from './Grammar'
import { Empty } from './primitives'
import '../styles/stats.css'

function display(n:number|null){return n===null?'기록 없음':n+'%'}
function signed(n:number){return (n>0?'+':'')+n}
const previousPeriod=['어제','지난주','지난달','지난해']
export function Stats(){
 const {progress,items,profile:p,setOverlay}=useApp()
 const course=useCourse()
 useListScroll()
 const [period,setPeriod]=useListField('period',1)
 const now=Date.now()
 const report=statsFor(p,progress,items,now,period)
 const {summary,prev,days,seconds,prevSeconds,skillStats,learned,mastered,mastery,weak}=report
 const previous=previousPeriod[period]
 const compare=period!==4&&(prev.primary>0||prevSeconds>0)
 const diffTime=Math.round(seconds)-Math.round(prevSeconds)
 function difference(delta:number,unit:string){
   if(!delta)return previous+' 대비 변화 없음'
   const formatted=unit==='시간'?(delta>0?'+':'−')+duration(Math.abs(delta)):signed(delta)+unit
   return previous+' 대비 '+formatted
 }
 const cards=[
 {icon:Clock3,name:'학습 시간',value:duration(seconds),note:compare?difference(diffTime,'시간'):'학습일 '+days.size+'일'},
 {icon:ListChecks,name:'푼 문제',value:summary.primary+'개',note:compare?difference(summary.primary-prev.primary,'개'):'재도전 '+summary.retry+'회'},
 {icon:Target,name:'최초 정답률',value:display(summary.rate),note:summary.rate!==null&&prev.rate!==null?difference(summary.rate-prev.rate,'%p'):'무힌트 정답 '+summary.correct+'개'},
 {icon:BookOpen,name:'암기율',value:display(mastery),note:learned.length+'개 중 '+mastered+'개 완료'}
 ]
 return <div className="stack loose">
  <div className="chips periods">{periods.map((label,i)=><button key={label} aria-pressed={period===i} onClick={()=>setPeriod(i)}>{label}</button>)}</div>
  <div className="metrics">{cards.map(({icon:Icon,name,value,note})=><article key={name} className="paper">
    <h3><Icon size={18}/>{name}</h3><strong>{value}</strong><small>{note}</small>
  </article>)}</div>
  {compare&&<ComparePeriods key={period} report={report} now={now} period={period}/>}
  <div className="report-grid">
   <section className="paper pad stack">
    <h2>영역별 정답률</h2>
    {skillStats.map(s=><div className="skill" key={s.name}><div className="spread">
      <span>{s.name}{s.eligible>0&&<small> · {s.eligible}문제</small>}</span>
      <strong>{s.delta!==null&&s.delta!==0&&<small>{signed(s.delta)}%p</small>}{display(s.rate)}</strong></div>
      <div className="progress-track"><span style={{width:(s.rate??0)+'%'}}/></div>
    </div>)}
    <div className="info-box"><div className="attempt-counts">
      <span>힌트 <b>{summary.hinted}회</b></span><span>직접 확인 <b>{summary.manual}회</b></span>
      <span>재도전 <b>{summary.retry}회</b></span><span>보충 성공 <b>{summary.fixed}개</b></span>
     </div>
     <small>첫 풀이에서 힌트 없이 맞힌 비율이에요. 직접 확인한 답과 재도전은 정답률 계산에서 제외해요.</small></div>
   </section>
   <Calendar now={now} report={report}/>
   <Focus weak={weak} period={period} key={period}/>
   <div className="paper pad stack">
    <h2>어휘 실력</h2>
    <div className="grade-level"><GraduationCap size={34}/>
     <strong>{course.manual||course.advanced||p.prefs.assessed!==null?grades[course.grade]:'진단 전'}</strong>
     {(course.manual||course.advanced)&&<small>{course.advanced?'승급':'직접 선택'}</small>}
    </div>
    {course.selected!==null?<p className="sub">{levels[course.level-1]} 기준이에요. 직접 선택한 시작 등급은 {grades[course.selected]}이고, 단계마다 따로 승급해요. 자동 추천으로 바꾸면 진단과 승급 기록을 반영해요.</p>:
     course.advanced?<p className="sub">{levels[course.level-1]}에서 {grades[course.start]}부터 시작해 승급한 현재 등급이에요.</p>:
     <p className="sub">{p.prefs.assessedAt?dateFormat(p.prefs.assessedAt)+'에 측정한 ':''}어휘 문제에 기반한 CEFR 참고 등급이에요. 말하기나 듣기 실력은 포함하지 않아요.</p>}
    <button className="secondary" onClick={()=>setOverlay({type:'diagnosis'})}>{p.prefs.assessed===null?'실력 진단하기':'다시 진단하기'}</button>
   </div>
  </div>
 </div>
}

type Report=ReturnType<typeof statsFor>

function ComparePeriods({report,now,period}:{report:Report,now:number,period:number}){
 const [open,setOpen]=useListField('compare/'+period,false)
 const {from,previous,summary,prev,seconds,prevSeconds,days,lastDays}=report
 const range=(start:number,end:number)=>{
   const full=(n:number)=>dateKey(n).replaceAll('-','.')
   const last=new Date(start).getFullYear()===new Date(end).getFullYear()?full(end).slice(5):full(end)
   return dateKey(start)===dateKey(end)?full(start):full(start)+' – '+last
 }
 const label=['오늘','이번 주','이번 달','올해'][period]
 const before=previousPeriod[period]
 const rows=[
  ['학습일',lastDays.size+'일',days.size+'일'],
  ['학습 시간',duration(prevSeconds),duration(seconds)],
  ['푼 문제',prev.primary+'개',summary.primary+'개'],
  ['최초 정답률',display(prev.rate),display(summary.rate)],
  ['힌트 사용',prev.hinted+'회',summary.hinted+'회'],
  ['직접 확인',prev.manual+'회',summary.manual+'회'],
  ['재도전',prev.retry+'회',summary.retry+'회']
 ]
 return <details className="compare-periods paper" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary><span>{before} · {label} 비교</span><ChevronDown size={17}/></summary>
  <div className="period-body stack tight">
   <small>{before} · {range(previous,+shift(from,-1))}<br/>{label} · {range(from,now)}</small>
   <table aria-label="학습 기록 비교">
    <thead><tr><th scope="col">항목</th><th scope="col">{before}</th><th scope="col">{label}</th></tr></thead>
    <tbody>{rows.map(([title,last,current])=><tr key={title}><th scope="row">{title}</th><td>{last}</td><td>{current}</td></tr>)}</tbody>
   </table>
  </div>
 </details>
}
function Calendar({now,report}:{now:number,report:Report}){
 const {progress}=useApp()
 const [choice,setChoice]=useListField('date','')
 const {byDay,streaks}=report
 const today=new Date(now),todayKey=dateKey(today)
 const selected=choice||todayKey
 const view=new Date(selected+'T12:00')
 const year=view.getFullYear(),month=view.getMonth()
 const canAdvance=year!==today.getFullYear()||month!==today.getMonth()
 const move=(n:number)=>{
   const key=monthSelection(new Date(year,month+n,1),today,progress.days)
   setChoice(key===todayKey?'':key)
 }
 const log=progress.all.filter(a=>dateKey(a.time)===selected)
 const day=summarize(log)
 const extra=log.filter(a=>a.assessment).length
 return <section className="paper pad stack calendar">
  <div className="spread wrap"><h2>{year}년 {month+1}월</h2><div className="row">
   {selected!==todayKey&&<button type="button" className="text-action accent" aria-label="달력에서 오늘로 이동" onClick={()=>setChoice('')}>오늘</button>}
   <button type="button" className="icon" onClick={()=>move(-1)} aria-label="이전 달"><ChevronLeft size={19}/></button>
   <button type="button" className="icon" disabled={!canAdvance} onClick={()=>move(1)} aria-label="다음 달"><ChevronRight size={19}/></button>
  </div></div>
  <div className="month-grid">{[...'월화수목금토일'].map(d=><small key={d}>{d}</small>)}
  {monthDates(view).map((d,i)=>{
   if(!d)return <span key={'blank'+i}/>
   const k=dateKey(d)
   const learned=progress.days.has(k)
   return <button type="button" key={k} aria-label={dateFormat(d)+(learned?' 학습함':'')} aria-current={k===todayKey?'date':undefined} disabled={k>todayKey} aria-pressed={selected===k} className={learned?'learned':''} onClick={()=>setChoice(k===todayKey?'':k)}>{d.getDate()}</button>
  })}</div>
  <div className="day-summary stack tight">
   <div className="spread wrap sub" aria-live="polite"><span>{dateFormat(view)}</span><strong>{duration(byDay[selected]??0)} · {day.primary?day.primary+'문제':day.retry?'재도전 '+day.retry+'회':extra?'진단 '+extra+'문제':'0문제'}</strong></div>
   {log.length>0&&<DayHistory key={selected} log={log} extra={extra}/>}
  </div>
  <div className="spread wrap streak-row"><span className="row"><Flame fill="#ff9758" color="#ff9758" size={20}/>{streaks.current}일 연속</span><small>최고 기록 {streaks.best}일</small></div>
 </section>
}

function outcome(a:Attempt){
 if(a.result==='self')return a.selfOK===undefined?'확인 대기':a.selfOK?'직접 확인 · 맞음':'직접 확인 · 다시'
 if(a.result==='revealed')return '정답 공개'
 if(a.result==='wrong')return '오답'
 return a.hint?'힌트 후 정답':'정답'
}

function DayHistory({log,extra}:{log:Attempt[],extra:number}){
 const {items,profile,setOverlay}=useApp()
 const key='history/'+dateKey(log[0].time)
 const [limit,setLimit]=useListField(key+'/limit',5)
 const [open,setOpen]=useListField(key,false)
 const summary=summarize(log)
 return <details className="daily-record" open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary>이날의 풀이 기록<ChevronDown size={16}/></summary>
  {open&&<div className="stack tight">
   <small>최초 정답률 {display(summary.rate)} · 재도전 {summary.retry}회{extra>0?' · 진단 '+extra+'문제':''}</small>
   <div>{log.slice(-limit).reverse().map(a=>{
     const base=items.get(a.item)
     const item=base?correction(profile,base,a).original:undefined
     const labelItem=item??sourceQuestion(profile,a)?.personal
     const label=(a.assessment?'진단 · ':a.retry?'재도전 · ':'')+taskLabel(a.type)
     const clock=new Date(a.time).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false})
     return <button type="button" className="report-item" key={a.id} data-list-row={'day/'+a.id} disabled={!item||!base} onClick={()=>item&&setOverlay({type:'detail',item})}>
       <small>{clock} · {label} · {outcome(a)}</small>
       {labelItem?<><span lang="en">{labelItem.en}</span><small>{labelItem.ko}</small></>:<span>현재 기기에 없는 표현</span>}
     </button>
   })}</div>
   {limit<log.length&&<button type="button" className="minor" onClick={()=>setLimit(limit+10)}>이전 기록 더 보기</button>}
  </div>}
 </details>
}

function Focus({weak,period}:{weak:Report['weak'],period:number}){
 const {setOverlay,profile,start,go}=useApp()
 const [limit,setLimit]=useListField('weak/'+period,5)
 const grammar=[...new Set(weak.slice(0,limit).map(w=>grammarFor(w.item)).filter((s):s is string=>!!s))]
 const practice=weak.filter(({item,selected})=>!needsMic(selected.type)&&!manuallyCompleted(profile.meta,item)&&useable(item,selected.type)).slice(0,10)
 const notice=previewNotice(practice)
 const review=()=>start(periods[period]+' 오답 복습',practice.map(({item,selected})=>reviewQuestion(profile,item,selected)))
 return <section className="paper pad stack period-focus">
  <div className="spread wrap"><h2>집중할 표현</h2><button className="text-action accent" onClick={()=>go('review','wrong')}>오답노트 <ArrowRight size={15}/></button></div>
  {weak.length?<><div>{weak.slice(0,limit).map(({selected,item,count,skill})=>
    <button type="button" className="report-item" key={selected.id} data-list-row={'focus/'+selected.id} onClick={()=>setOverlay({type:'detail',item})}>
     <span lang="en">{item.en}</span><small>{item.ko}</small>
     <small>{skills[skill]} · {count}회 오답</small>
    </button>)}</div>
    {limit<weak.length&&<button className="minor" onClick={()=>setLimit(limit+10)}>표현 더 보기 · {weak.length-limit}개 남음</button>}
    {grammar.length>0&&<div className="weak-grammar"><h3>복습할 문법</h3>{grammar.map(g=><GrammarLink key={g} name={g} showName back="통계로 돌아가기"/>)}</div>}
    {notice&&<small id="focus-notice" className="scope-notice">{notice}</small>}
    {!!practice.length&&<button className="secondary" aria-describedby={notice?'focus-notice':undefined} onClick={review}>오답 {practice.length}문제 복습하기</button>}
  </>:<Empty icon={<CheckCircle2/>} title="이 기간에는 남은 오답이 없어요" note="문제를 풀면 자주 틀린 표현부터 보여드릴게요."/>}
 </section>
}
