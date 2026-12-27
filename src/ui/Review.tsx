import {useLayoutEffect,useRef} from 'react'
import {useListField,useListScroll} from './listView'
import { CalendarCheck2, CheckCircle2, CircleAlert, Filter, Clock3, Play, Search, Star, X, RotateCcw } from 'lucide-react'
import {useApp} from '../app'
import {levels,dateKey,taskTypes,taskLabel,skills,type Item,type Attempt} from '../domain/model'
import {nextLabel} from '../domain/progress'
import {Empty,Listen} from './primitives'
import {correction,reviewRows} from '../domain/review'
import {materialState,previewNotice} from '../domain/validation'
import {reviewQuestion} from '../domain/replay'
import {useable} from '../domain/plan'
import {favoriteChange,recordedItem} from '../domain/senses'
import {manuallyCompleted} from '../domain/manualMastery'
import {needsMic} from '../domain/taskSupport'
const category=['오늘 복습','오답노트','취약 영역','복습 예정','졸업 기록']
const destinations=['','wrong','weak','upcoming','graduated']
const defaults={query:'',filter:false,date:'',level:'',kind:'',skill:'',sort:'due',star:false,max:30}
export function Review(){
 const {progress,items,profile,go,start,time,route,setOverlay,changeMeta}=useApp()
 const tab=Math.max(0,destinations.indexOf(route.id))
 useListScroll(destinations[tab])
 const searchLabel=tab===1?'오답 검색':'복습 검색'
 const [byTab,storeFilters]=useListField<Record<number,typeof defaults>>('conditions',{})
 const {query,filter,date,level,kind,skill,sort,star,max}=byTab[tab]??defaults
 const change=(patch:Partial<typeof defaults>)=>storeFilters(prev=>({...prev,[tab]:{...defaults,...prev[tab],max:30,...patch}}))
 const sorted=progress.ordered.filter(t=>items.has(t.item))
 const scheduled=sorted.filter(t=>!manuallyCompleted(profile.meta,recordedItem(items.get(t.item)!,t.attempts.at(-1)?.sense)))
 const due=scheduled.filter(t=>+t.card.due<=time)
 const graduated=sorted.filter(t=>t.graduated)
 const weak=scheduled.filter(t=>t.attempts.slice(-3).some(a=>a.rating<=2)&&!t.graduated)
 const wrong=sorted.filter(t=>t.errors.length&&!t.graduated)
 const upcoming=scheduled.filter(t=>+t.card.due>time)
 const groups=[due,wrong,weak,upcoming,graduated]
 const hasFilter=date||level||kind||skill||star
 const rows=reviewRows(groups[tab],profile,items,tab===1||tab===4,{date,kind,level,skill,star,query}).sort((a,b)=>
   sort==='new'?b.selected.time-a.selected.time:sort==='errors'?b.errors.length-a.errors.length:+a.track.card.due-+b.track.card.due)
 const speechSelected=skill==='3'||kind==='speak'||kind==='repeat'
 const available=rows.filter(r=>(speechSelected||!needsMic(r.selected.type))&&!manuallyCompleted(profile.meta,r.item)&&useable(r.item,r.selected.type)).slice(0,10)
 const notice=previewNotice(available)
 const clear=()=>change({...defaults,filter})
 const review=(entries:typeof rows,direct=false)=>start(category[tab],entries.map(({item,selected})=>reviewQuestion(profile,item,selected)),undefined,direct)
 return <div className="stack loose">
   <section className="review-info" aria-label="복습 목록">
    {[CalendarCheck2,CircleAlert,RotateCcw,Clock3,CheckCircle2].map((Icon,i)=>
     <button key={category[i]} className="paper review-count" onClick={()=>go('review',destinations[i])}
      aria-label={category[i]} aria-describedby={'review-count-'+i} aria-pressed={tab===i}>
      <span className="stat-icon" aria-hidden="true"><Icon/></span>
      <span>{category[i]}<strong id={'review-count-'+i}>{groups[i].length.toLocaleString('ko-KR')}개</strong></span>
     </button>)}
   </section>
   <section className="paper pad stack">
    {(groups[tab].length>0||query||hasFilter)&&<>
     <div className="row filters">
      <div className="search"><Search size={18}/><input type="search" aria-label={searchLabel} aria-description="영어, 뜻, 내 답, 메모로 검색할 수 있어요." value={query} onChange={e=>change({query:e.target.value})} placeholder={searchLabel}/></div>
      <button className={'minor'+(hasFilter?' accent':'')} onClick={()=>change({filter:!filter,max})} aria-expanded={filter}><Filter size={16}/>필터 {hasFilter?'· 적용 중':''}</button>
     </div>
     {filter&&<div className="filter-panel">
      <label>풀이 날짜<input type="date" value={date} onChange={e=>change({date:e.target.value})}/></label>
      <label>학습 단계<select value={level} onChange={e=>change({level:e.target.value})}><option value="">전체</option>{levels.map((l,i)=><option value={i+1} key={l}>{l}</option>)}</select></label>
      <label>문제 유형<select value={kind} onChange={e=>change({kind:e.target.value})}><option value="">전체</option>{taskTypes.map(t=><option value={t} key={t}>{taskLabel(t)}</option>)}</select></label>
      <label>영역<select value={skill} onChange={e=>change({skill:e.target.value})}><option value="">전체</option>{skills.map((t,i)=><option key={t} value={i}>{t}</option>)}</select></label>
      <label>정렬<select value={sort} onChange={e=>change({sort:e.target.value})}><option value="due">복습일 순</option><option value="errors">오답 많은 순</option><option value="new">최근 풀이 순</option></select></label>
      <div className="row"><button className="minor" onClick={()=>change({star:!star})} aria-pressed={star}><Star size={17} fill={star?'currentColor':'none'}/>즐겨찾기</button><button className="text-action" onClick={clear}><X size={16}/>초기화</button></div>
     </div>}
    </>}
    {rows.length>0?<><div className="spread wrap"><div><p className="sub">{rows.length}개 표현 · 영역별 기록</p>
     {notice&&<small id="batch-notice" className="scope-notice">{notice}</small>}</div>
    {!available.length&&rows.some(r=>needsMic(r.selected.type)||manuallyCompleted(profile.meta,r.item))?
     <small>다시 풀려면 각 문제의 재생 버튼을 눌러 주세요.</small>:
     <button className="primary" aria-describedby={notice?'batch-notice':undefined} disabled={!available.length} onClick={()=>review(available)}><Play size={16} fill="currentColor"/>{available.length?available.length+'문제 복습하기':rows.some(r=>!r.item.ko)?'뜻을 추가해 주세요':'복습할 수 없어요'}</button>}</div>
    <div className="items">{rows.slice(0,max).map(row=>{
     const {item,track:t,selected,errors}=row
     const favorite=profile.meta[t.item]?.favorite
     const status=materialState(item)
     return <div className="entry" key={t.item+t.skill} data-list-row={t.item+'|'+t.skill}>
      <div className="spread">
       <button className="entry-main" onClick={event=>{event.currentTarget.focus({preventScroll:true});setOverlay({type:'detail',item})}}><strong lang="en">{item.en}</strong><span>{item.ko}</span>
        <small>{skills[t.skill]} · Lv. {item.level} · 오답 {errors.length}회{status==='pending'?' · 검토 중':status==='excluded'?' · 출제 보류':''}</small></button>
       <div className="row entry-tools"><Listen phrase={item.en} ipa={item.ipa}/><button className="icon" aria-pressed={!!favorite} aria-label="즐겨찾기" onClick={()=>changeMeta(t.item,favoriteChange(item,profile.meta[t.item]))}><Star size={20} fill={favorite?'#ffbc46':'none'} color={favorite?'#ecaa34':'currentColor'}/></button>
       <button className="icon" disabled={!useable(item,selected.type)} onClick={()=>review([row],true)} aria-label="이 문제 복습" aria-description={status==='pending'?'검토 중인 문제예요.':undefined}><Play size={18}/></button></div>
      </div>
      <div className="row wrap">
       <small className="row"><Clock3 size={15}/>{manuallyCompleted(profile.meta,item)?'암기 완료 · 자동 복습 제외':nextLabel(t.card.due)}</small>
       {!!errors.length&&<Mistakes key={selected.id} item={item} errors={errors}/>}
      </div>
     </div>
    })}</div>
    {max<rows.length&&<button className="secondary" onClick={()=>change({max:max+30})}>더 보기</button>}</>:
    <Empty icon={<CheckCircle2 size={28}/>} title={groups[tab].length?'일치하는 기록이 없어요':['지금 복습할 표현이 없어요','아직 오답이 없어요','취약한 영역이 없어요','예정된 복습이 없어요','아직 졸업한 표현이 없어요'][tab]}
     note={groups[tab].length?'다른 검색어나 필터를 선택해 보세요.':tab===0&&upcoming.length?'다음 복습은 '+nextLabel(upcoming[0].card.due)+'예요.':tab===4?'서로 다른 세트에서 두 번 연속 힌트 없이 맞히면 이곳에 모여요.':'학습을 시작하면 단어와 영역별로 복습 일정이 만들어져요.'}>
     {groups[tab].length?<button className="secondary" onClick={clear}>필터 초기화</button>:<button className="secondary" onClick={()=>go('learn')}>학습하러 가기</button>}
    </Empty>}
   </section>
 </div>
}
function Mistakes({item,errors}:{item:Item,errors:Attempt[]}){
 const {profile,setOverlay}=useApp()
 const key='errors/'+errors[0]?.id
 const [open,setOpen]=useListField(key,false)
 const [max,setMax]=useListField(key+'/limit',5)
 const panel=useRef<HTMLDetailsElement>(null)
 const reveal=useRef<number|null>(null)
 useLayoutEffect(()=>{
  const index=reveal.current
  reveal.current=null
  if(!open||index===null)return
  const target=panel.current?.querySelectorAll<HTMLElement>('.error-record')[index]
  if(!target)return
  if(index>0)target.focus({preventScroll:true})
  target.scrollIntoView({block:'nearest'})
  // Keep the disclosure control in view when an answer is taller than the screen.
  if(index===0)panel.current?.querySelector('summary')?.scrollIntoView({block:'nearest'})
 },[open,max])
 return <details ref={panel} className="errors" open={open} onToggle={e=>{
   // A restored open disclosure must not override the saved list position.
   if(!open&&e.currentTarget.open)reveal.current=0
   setOpen(e.currentTarget.open)
 }}>
   <summary>{open?'내 오답 접기':'내 오답 보기'}</summary>
   {open&&errors.slice(-max).reverse().map(a=>{
    const {original,answer,sentence}=correction(profile,item,a)
    return <section className="error-record" tabIndex={-1} key={a.id}>
      <small>{dateKey(a.time)} · {taskLabel(a.type)}</small>
      <strong lang="en">{sentence}</strong>
      <p>{a.result==='revealed'?'정답을 공개했어요':'내 답 · '+(a.answer||'입력 없음')}</p>
      <div>정답 · {answer||original.en}</div>
      {original.ko!==answer&&<small>{original.ko}</small>}
      {original.ko!==item.ko&&item.id.startsWith('user-')&&<small>풀이 당시의 뜻이에요. 새 문제에는 수정한 뜻을 사용해요.</small>}
      <button type="button" className="accent text-action" onClick={()=>setOverlay({type:'detail',item:original})}>표현과 해설 보기</button>
    </section>
   })}
   {open&&max<errors.length&&<button className="minor" onClick={()=>{reveal.current=max;setMax(max+5)}}>이전 오답 더 보기</button>}
 </details>
}
