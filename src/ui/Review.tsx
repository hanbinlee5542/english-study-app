import { useState } from 'react'
import { CalendarCheck2, CheckCircle2, CircleAlert, Filter, Clock3, Play, Search, Star, X, RotateCcw } from 'lucide-react'
import {useApp} from '../app'
import {levels,dateKey,taskTypes,taskLabel,skills,type Item} from '../domain/model'
import {nextLabel,type Track} from '../domain/progress'
import {Empty,Listen} from './primitives'
import {inSense} from '../domain/senses'
const category=['오늘 복습','오답노트','취약 영역','복습 예정','졸업 기록']
export function Review(){
 const {progress,items,profile,go,start,time,route,setOverlay,changeMeta}=useApp()
 const [tab,setTab]=useState(route.id==='wrong'?1:route.id==='weak'?2:0)
 const [query,setQuery]=useState('')
 const [filter,setFilter]=useState(false)
 const [date,setDate]=useState('')
 const [level,setLevel]=useState('')
 const [kind,setKind]=useState('')
 const [skill,setSkill]=useState('')
 const [sort,setSort]=useState('due')
 const [star,setStar]=useState(false)
 const [max,setMax]=useState(30)
 const sorted=progress.ordered.filter(t=>items.has(t.item))
 const due=sorted.filter(t=>+t.card.due<=time)
 const graduated=sorted.filter(t=>t.graduated)
 const weak=sorted.filter(t=>t.attempts.slice(-3).some(a=>a.rating<=2)&&!t.graduated)
 const wrong=sorted.filter(t=>t.errors.length&&!t.graduated)
 const upcoming=sorted.filter(t=>+t.card.due>time)
 const groups=[due,wrong,weak,upcoming,graduated]
 const hasFilter=date||level||kind||skill||star
 const trackItem=(t:Track)=>inSense(items.get(t.item)!,(tab===1||tab===4?t.errors:t.attempts).at(-1)?.sense)
 function matches(track:Track,item:Item){
  const log=tab===1||tab===4?track.errors:track.attempts
  const m=profile.meta[item.id]
  const search=[item.en,item.ko,m?.memo,...log.map(a=>a.answer)].join(' ').toLowerCase()
  return search.includes(query.trim().toLowerCase())&&(!level||item.level===+level)&&(!kind||log.some(a=>a.type===kind))&&
   (!skill||track.skill===+skill)&&(!date||log.some(a=>dateKey(a.time)===date))&&(!star||m?.favorite)
 }
 const rows=groups[tab].filter(t=>matches(t,trackItem(t))).sort((a,b)=>sort==='new'?b.attempts.at(-1)!.time-a.attempts.at(-1)!.time:
   sort==='errors'?b.errors.length-a.errors.length:+a.card.due-+b.card.due)
 const clear=()=>{setQuery('');setDate('');setLevel('');setKind('');setSkill('');setStar(false);setSort('due')}
 const review=(tracks:Track[])=>start(category[tab],tracks.slice(0,10).map(t=>({item:trackItem(t),type:tab===1?t.errors.at(-1)!.type:t.last})))
 return <div className="stack loose">
   <section className="review-info">
    {[CalendarCheck2,CircleAlert,RotateCcw].map((Icon,i)=>
     <button key={i} className="paper review-count" onClick={()=>{setTab(i);clear()}} aria-pressed={tab===i}>
      <span className="stat-icon"><Icon/></span><span>{category[i]}<strong>{groups[i].length}개</strong></span>
     </button>)}
   </section>
   <section className="paper pad stack">
    <div className="tabs">{category.map((label,i)=><button key={label} aria-pressed={tab===i} onClick={()=>{setTab(i);clear();setMax(30)}}>{label}</button>)}</div>
    {(groups[tab].length>0||query||hasFilter)&&<>
     <div className="row filters">
      <div className="search"><Search size={18}/><input type="search" aria-label="오답 검색" value={query} onChange={e=>setQuery(e.target.value)} placeholder="영어, 뜻, 오답, 메모 검색"/></div>
      <button className={'minor'+(hasFilter?' accent':'')} onClick={()=>setFilter(!filter)} aria-expanded={filter}><Filter size={16}/>필터 {hasFilter?'· 적용 중':''}</button>
     </div>
     {filter&&<div className="filter-panel">
      <label>풀이 날짜<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label>학습 단계<select value={level} onChange={e=>setLevel(e.target.value)}><option value="">전체</option>{levels.map((l,i)=><option value={i+1} key={l}>{l}</option>)}</select></label>
      <label>문제 유형<select value={kind} onChange={e=>setKind(e.target.value)}><option value="">전체</option>{taskTypes.map(t=><option value={t} key={t}>{taskLabel(t)}</option>)}</select></label>
      <label>영역<select value={skill} onChange={e=>setSkill(e.target.value)}><option value="">전체</option>{skills.map((t,i)=><option key={t} value={i}>{t}</option>)}</select></label>
      <label>정렬<select value={sort} onChange={e=>setSort(e.target.value)}><option value="due">복습일 순</option><option value="errors">오답 많은 순</option><option value="new">최근 풀이 순</option></select></label>
      <div className="row"><button className="minor" onClick={()=>setStar(!star)} aria-pressed={star}><Star size={17} fill={star?'currentColor':'none'}/>즐겨찾기</button><button className="text-action" onClick={clear}><X size={16}/>초기화</button></div>
     </div>}
    </>}
    {rows.length>0?<><div className="spread wrap"><p className="sub">{rows.length}개 표현 · 영역별 기록</p>
    <button className="primary" onClick={()=>review(rows)}><Play size={16} fill="currentColor"/>{Math.min(rows.length,10)}문제 복습하기</button></div>
    <div className="items">{rows.slice(0,max).map(t=>{
     const item=trackItem(t)
     const favorite=profile.meta[t.item]?.favorite
     return <div className="entry" key={t.item+t.skill}>
      <div className="spread">
       <button className="entry-main" onClick={()=>setOverlay({type:'detail',item})}><strong lang="en">{item.en}</strong><span>{item.ko}</span>
        <small>{skills[t.skill]} · Lv. {item.level} · 오답 {t.errors.length}회</small></button>
       <div className="row entry-tools"><Listen phrase={item.en}/><button className="icon" aria-pressed={!!favorite} aria-label="즐겨찾기" onClick={()=>changeMeta(t.item,{favorite:!favorite})}><Star size={20} fill={favorite?'#ffbc46':'none'} color={favorite?'#ecaa34':'currentColor'}/></button>
       <button className="icon" onClick={()=>review([t])} aria-label="이 문제 복습"><Play size={18}/></button></div>
      </div>
      <div className="row">
       <small className="row"><Clock3 size={15}/>{nextLabel(t.card.due)}</small>
       {!!t.errors.length&&<details className="errors"><summary>내 오답 보기</summary>{t.errors.slice().reverse().map(a=><p key={a.id}>{dateKey(a.time)} · {taskLabel(a.type)} · {a.answer||'정답 공개'}{a.sense&&' → '+a.sense}</p>)}</details>}
      </div>
     </div>
    })}</div>
    {max<rows.length&&<button className="secondary" onClick={()=>setMax(max+30)}>더 보기</button>}</>:
    <Empty icon={<CheckCircle2 size={28}/>} title={groups[tab].length?'일치하는 기록이 없어요':['지금 복습할 표현이 없어요','아직 오답이 없어요','취약한 영역이 없어요','예정된 복습이 없어요','아직 졸업한 표현이 없어요'][tab]}
     note={groups[tab].length?'다른 검색어나 필터를 선택해 보세요.':tab===0&&upcoming.length?'다음 복습은 '+nextLabel(upcoming[0].card.due)+'예요.':tab===4?'서로 다른 세트에서 두 번 연속 힌트 없이 맞히면 이곳에 모여요.':'학습을 시작하면 단어와 영역별로 복습 일정이 만들어져요.'}>
     {groups[tab].length?<button className="secondary" onClick={clear}>필터 초기화</button>:<button className="secondary" onClick={()=>go('learn')}>학습하러 가기</button>}
    </Empty>}
   </section>
 </div>
}
