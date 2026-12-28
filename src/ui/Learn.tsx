import {lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react'
import {ArrowUp,Check,ChevronDown,GraduationCap,Play,SlidersHorizontal, Sparkles, ChevronRight,Infinity as InfinityIcon} from 'lucide-react'
import {useApp,useCourse} from '../app'
import {subtopics} from '../content/subtopics'
import '../content/forms'
import {acrossGrades,optionalMaterial,studyConfig} from '../domain/recommendation'
import {previewNotice} from '../domain/validation'
import {savedItem} from '../domain/senses'
import {searchText} from '../domain/search'
import {betaBuild,gradeLimit} from '../beta/edition'
import {grades,gradeLabels,levels,taskLabel,taskTypes,type Config,type Task,topics,initialConfig} from '../domain/model'
import {exampleForSet} from '../domain/selection'
import {courseTypes,filterItems,plan,suggested,typesForLevel,useable} from '../domain/plan'
import {PromotionCard} from './PromotionCard'
import {suggestChanges,type Suggestion} from '../domain/suggestions'
import { Toggle } from './primitives'
import {useBarHeight} from './barHeight'
import {useListField,useListScroll} from './listView'
const ImportDialog=lazy(()=>import('./Import').then(m=>({default:m.ImportDialog})))

export function Learn(){
 const {profile:p,bank,items,progress,changePrefs,start,setOverlay,route,active,go}=useApp()
 const actions=useBarHeight<HTMLDivElement>('--actions-height')
 const c=useMemo(()=>({...p.prefs.config,types:courseTypes(p.prefs.config)}),[p.prefs.config])
 const all=!betaBuild&&acrossGrades(c)
 const course=useCourse()
 const estimate=course.automaticGrade
 const grade=all?null:course.grade
 const optional=useMemo(()=>betaBuild?undefined:optionalMaterial(bank,c.level,grade),[bank,c.level,grade])
 const extras=optional?.pending?(optional.personal?'검토 중인 자료와 직접 추가한 표현':'검토 중인 자료'):optional?.personal?'직접 추가한 표현':''
 const expanded=!!extras&&c.access==='preview'
 const effective=useMemo(()=>studyConfig({...c,grade,origin:course.start,autoGrade:!all},estimate,expanded,all),[c,grade,course.start,estimate,expanded,all])
 const levelsTitle=useRef<HTMLHeadingElement>(null)
 const settingsTitle=useRef<HTMLHeadingElement>(null)
 const summary=useRef<HTMLDivElement>(null)
 const [atSettings,setAtSettings]=useState(false)
 useEffect(()=>{
  const panel=settingsTitle.current?.closest('aside')
  if(!panel||!window.IntersectionObserver)return
  const observer=new IntersectionObserver(([entry])=>setAtSettings(entry.isIntersecting),{rootMargin:'0px 0px -215px'})
  observer.observe(panel)
  return ()=>observer.disconnect()
 },[])
 useListScroll()
 const [open,setOpen]=useListField('advanced',route.id==='settings')
 const [ownSize,setOwnSize]=useState(![5,10,20,0].includes(c.size))
 const [sizeValue,setSize]=useState(String(c.size||10))
 const [undo,setUndo]=useState<{change:Partial<Config>,expected:string,label:string}>()
 const [adding,setAdding]=useState('')
 const [added,setAdded]=useState<{id:string,query:string}>()
 const resultSummary=useRef<HTMLElement>(null)
 const change=(fields:Partial<Config>)=>{
  setUndo(undefined)
  changePrefs({config:{...p.prefs.config,...fields}})
 }
 function apply(suggestion:Suggestion){
   const config={...c,...suggestion.change}
   if(!config.query.trim())delete config.queryExact
   setUndo({change:c,expected:JSON.stringify(config),label:suggestion.label})
   changePrefs({config})
 }
 const query=searchText(c.query)
 const results=useMemo(()=>{
  const all=filterItems(bank,effective.queryExact?{...effective,queryExact:false}:effective,p.meta)
  if(!query)return {pool:all,count:all.length,exact:0}
  const exact=filterItems(all,{...effective,queryExact:true},p.meta)
  return {pool:c.queryExact?exact:all,count:all.length,exact:exact.length}
 },[bank,c,effective,query,p.meta])
 const pool=results.pool
 const existing=useMemo(()=>{
  if(!query||pool.length)return
  const id=added?.query===query?added.id:Object.keys(p.meta).find(id=>{
   const item=items.get(id)
   return p.meta[id].saved&&item&&searchText(item.en)===query
  })
  const item=id&&items.get(id)
  if(item&&p.meta[item.id]?.saved)return savedItem(item,p.meta[item.id])
 },[query,pool,added,items,p.meta])
 const preview=useMemo(()=>plan({bank,pool,progress,meta:p.meta,types:c.types,size:c.size,ratio:c.review,grade:grade??estimate,scope:effective}),[bank,pool,progress,p.meta,c,effective,estimate,grade])
 const count=preview.rows.length
 const group=subtopics.get(c.topic)
 const parent=group?.parent??c.topic
 const desc=group?.label||c.topic||c.query||levels[c.level-1]
 const choices=useMemo(()=>{
  if(!parent)return []
  const groups=[...subtopics.values()].filter(g=>g.parent===parent)
  if(!groups.length)return []
  const all=group?filterItems(bank,{...effective,topic:parent},p.meta):pool
  return [{key:parent,label:parent+' 전체',count:all.length},...groups.map(g=>({
   key:g.key,label:g.label,count:g===group?pool.length:filterItems(all,{...effective,topic:g.key},p.meta).length,
  }))]
 },[bank,c,effective,parent,group,pool,p.meta])
 const example=useMemo(()=>exampleForSet(pool,preview.rows,grade??estimate,c.grade==null&&p.prefs.assessed==null&&!c.topic&&!c.query.trim()),[pool,preview.rows,c,estimate,grade,p.prefs.assessed])
 const supported=useMemo(()=>new Set(taskTypes.filter(t=>bank.some(i=>i.level===c.level&&useable(i,t)))),[bank,c.level])
 const incompatible=c.types.filter(t=>!supported.has(t))
 const setLevel=(level:number)=>change(typesForLevel(p.prefs.config,level))
 const toggle=(type:Task)=>{
  const types=c.types.includes(type)?c.types.filter(t=>t!==type):[...c.types,type]
  if(types.length)change({types,manualTypes:true})
 }
 const invalidSize=ownSize&&(!Number.isInteger(+sizeValue)||+sizeValue<1||+sizeValue>200)
 const suggestions=useMemo(()=>invalidSize?[]:suggestChanges(bank,effective,count,p.meta),[bank,effective,count,invalidSize,p.meta])
 const extra=useMemo(()=>{
  if(betaBuild||invalidSize||count>=(c.size||10))return
  if(!all&&c.grade===null&&!expanded){
   const total=filterItems(bank,studyConfig(c,estimate,false,true),p.meta).length
   if(total>count)return {total,all:true}
  }
  if(!expanded&&extras){
   const total=filterItems(bank,studyConfig({...c,grade},estimate,true,all),p.meta).length
   if(total>count)return {total,all:false}
  }
 },[bank,c,grade,estimate,p.meta,all,expanded,extras,invalidSize,count])
 const notice=expanded?previewNotice(preview.rows):''
 const applied=undo&&undo.expected===JSON.stringify(c)?undo:undefined
 const unavailable=c.types.filter(t=>!pool.some(i=>useable(i,t)))
 const byType=c.types.filter(t=>!unavailable.includes(t)).map(type=>({
   type,count:preview.rows.filter(row=>row.type===type).length
 }))
 const included=byType.filter(t=>t.count>0).length
 const jump=()=>{
  const target=atSettings?levelsTitle.current:!count&&!invalidSize?summary.current:settingsTitle.current
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:'start'})
 }
 const play=()=>{
  if(count&&!invalidSize)start(desc+' 학습',preview.rows,effective)
 }
 return <div className="columns">
  <div className="stack loose">
   {active.length>0&&<div className="paper pad">
    <h2>이어서 학습하기</h2>
    {active.map(s=><button key={s.id} className="link-row" onClick={()=>go('study',s.id)}><Play size={18}/><span>{s.title}<small>{s.criteria?.grade!=null&&!s.criteria.focus&&grades[s.criteria.grade]+' · '}{s.queue.slice(0,s.cursor+Number(!!s.submitted)).filter(q=>!q.retry).length}문제 완료</small></span><ChevronRight size={18}/></button>)}
   </div>}
   <section>
    <div className="section-heading"><h2 ref={levelsTitle} tabIndex={-1}>학습 단계</h2><button className="text-action accent" onClick={()=>setOverlay({type:'diagnosis'})}><GraduationCap size={18}/> 실력 진단</button></div>
    <div className="levels">{levels.map((label,i)=><button className="paper level" key={label} aria-pressed={c.level===i+1} onClick={()=>setLevel(i+1)}>
     <span className="level-no">Lv. {i+1}</span><strong>{label}</strong>
     <span className="indicator">{c.level===i+1&&<Check size={14} strokeWidth={3}/>}</span>
    </button>)}</div>
    <div className="paper level-sample">
     <label>어휘 수준
      <span className="picker"><select value={all?-2:course.manual?course.grade:-1} onChange={e=>{
       const choice=Number(e.target.value)
       change({grade:choice<0?null:choice,allGrades:choice===-2,access:'verified'})
      }}>
       <option value={-1}>자동 추천 · {grades[estimate]} 기준</option>
       {!betaBuild&&<option value={-2}>전체 수준 · {grades[estimate]} 우선</option>}
       {grades.map((g,i)=><option key={g} disabled={i>gradeLimit} value={i}>{g} · {gradeLabels[i]}</option>)}
      </select><ChevronDown size={16} aria-hidden="true"/></span>
     </label>
     <div className="example">
      {example?<><span>예시</span><span lang="en">{example.en}</span></>
        :<small>{count?`조건에 맞는 표현 ${pool.length}개는 학습에서 확인해요.`:incompatible.length===c.types.length?'이 단계에 맞는 문제 유형을 선택하세요.':'일치하는 문제가 없어요. 주제나 어휘 수준을 조정해 보세요.'}</small>}
     </div>
    </div>
     {!!extras&&<div className="material-scope" role="group" aria-label="학습 자료 범위">
      <button type="button" aria-pressed={!expanded} onClick={()=>change({access:'verified'})}>검증 완료만</button>
      <button type="button" aria-pressed={expanded} onClick={()=>change({access:'preview',allGrades:all})}>{optional?.pending?'검토 중 포함':'내 표현 포함'}</button>
     </div>}
     {!!extras&&<p className="scope-note">{extras}도 {expanded?'함께 연습해요.':'선택할 수 있어요.'} 홈에서는 검증된 자료만 추천해요.</p>}
    <PromotionCard course={course} limited={!!(query||c.topic||c.manualTypes||grade!==course.grade||expanded)}/>
   </section>
   <section className="paper pad stack">
    <div className="spread"><h2>문제 유형</h2><button className="text-action accent" onClick={()=>change({types:suggested(c.level),manualTypes:false})}><Sparkles size={15}/> 추천 구성</button></div>
    <div className="chips type-options">{taskTypes.filter(t=>supported.has(t)||c.types.includes(t)).map(t=>{
      const enabled=supported.has(t)||c.types.includes(t)&&c.types.length>1
      return <button key={t} disabled={!enabled} aria-pressed={c.types.includes(t)} onClick={()=>toggle(t)}>{c.types.includes(t)&&<Check size={15}/>}<span>{taskLabel(t)}</span></button>
    })}</div>
    {incompatible.length?<p className="sub unavailable-types" role="status">
     {incompatible.map(taskLabel).join(', ')} 유형은 Lv. {c.level}에서 쓸 수 없어요. {count?'나머지 유형으로 연습할 수 있어요.':'다른 유형을 선택하거나 추천 구성을 눌러 주세요.'}
    </p>:<p className="sub">여러 유형을 함께 고를 수 있어요.{!supported.has('describe')&&' 그림 묘사는 Lv. 3·4에서 선택해요.'}</p>}
   </section>
   <section className="paper pad stack">
    <div className="spread"><h2>학습 주제</h2>
     <button className="text-action all-topics" aria-pressed={!c.topic} onClick={()=>change({topic:''})}>{!c.topic&&<Check size={15}/>}전체 랜덤</button>
    </div>
    <div className="chips topic-options">{topics.map(t=><button key={t} aria-pressed={parent===t} onClick={()=>change({topic:parent===t?'':t})}>{t}</button>)}</div>
    {choices.length>0&&<label className="subtopic">세부 주제
     <span className="picker"><select value={c.topic} onChange={e=>change({topic:e.target.value})}>
      {choices.map(({key,label,count})=><option key={key} value={key} disabled={!count&&key!==parent&&key!==c.topic}>{label} · {count}개</option>)}
     </select><ChevronDown size={16} aria-hidden="true"/></span>
    </label>}
    <div className="stack tight">
     <input value={c.query} type="search" onChange={e=>{
      const query=e.target.value
      setAdded(undefined)
      change(query.trim()?{query}:{query,queryExact:false})
     }} aria-label="주제 직접 입력" placeholder="주제, 단어, 문장으로 검색해 보세요" maxLength={3000}/>
     {!!query&&<div className="study-matches">
      <small ref={resultSummary} tabIndex={-1} aria-live="polite">검색 결과 {pool.length.toLocaleString('ko-KR')}개</small>
      {(c.queryExact||results.exact>0&&results.exact<results.count)&&<button type="button" className="text-action" aria-pressed={!!c.queryExact} onClick={()=>change({queryExact:!c.queryExact})}>
       {c.queryExact&&<Check size={16}/>}정확히 일치{!c.queryExact&&' · '+results.exact+'개'}
      </button>}
      {!pool.length&&existing&&<button type="button" className="text-action accent" onClick={()=>setOverlay({type:'detail',item:existing})}>저장한 표현 보기</button>}
      {!pool.length&&!existing&&!extra&&<button type="button" className="text-action accent" aria-haspopup="dialog" onClick={e=>{e.currentTarget.focus({preventScroll:true});setAdding(c.query.trim())}}>단어장에 직접 추가</button>}
     </div>}
    </div>
    {adding&&<Suspense fallback={<small role="status">입력 화면을 열고 있어요.</small>}>
     <ImportDialog initialQuery={adding} close={()=>setAdding('')} onAdded={ids=>{
      if(ids.length===1)setAdded({id:ids[0],query:searchText(adding)})
      requestAnimationFrame(()=>resultSummary.current?.focus({preventScroll:true}))
     }}/>
    </Suspense>}
   </section>
  </div>
  <aside className="stack panel-side">
   <section className="paper pad stack">
    <div className="spread"><h2 ref={settingsTitle} tabIndex={-1}>학습 설정</h2><button className="text-action" onClick={()=>{setUndo(undefined);changePrefs({config:initialConfig});setOwnSize(false);go('learn')}}>초기화</button></div>
    <div className="stack tight">
    <div className="row spread"><h3>문제 수</h3><small>출제 가능 {(preview.available??pool.length).toLocaleString('ko-KR')}개</small></div>
    {preview.available!==undefined&&preview.available>pool.length&&<small>같은 표현도 뜻마다 한 문제로 세요.</small>}
    <div className="chips">{[5,10,20,0].map(n=><button key={n} aria-pressed={!ownSize&&c.size===n} onClick={()=>{setOwnSize(false);change({size:n})}}>{n?n+'개':<><InfinityIcon size={16}/>무제한</>}</button>)}
    <button aria-pressed={ownSize} onClick={()=>{setOwnSize(true);setSize(String(c.size||10));change({size:c.size||10})}}>직접 입력</button></div>
    {ownSize&&<input min={1} max={200} type="number" placeholder="1~200" aria-label="문제 수" value={sizeValue} onChange={e=>{setSize(e.target.value);if(+e.target.value>0&&+e.target.value<=200&&Number.isInteger(+e.target.value))change({size:+e.target.value})}}/>}
    </div>
    <hr/>
    <button className="spread expand" aria-expanded={open} onClick={()=>setOpen(!open)}><SlidersHorizontal size={18}/>세부 설정<ChevronDown size={18}/></button>
    {open&&<div className="stack">
     <label>복습 비율<select value={c.review} onChange={e=>change({review:+e.target.value})}><option value={-1}>자동 조절</option>{Array.from({length:11},(_,i)=><option value={i*10} key={i}>{i*10}%</option>)}</select></label>
     {c.review===-1&&effective.grade!==null&&!expanded&&<small>{preview.rows.some(r=>r.bridge)?'A1 첫 100문제는 입문 복습을 섞고 쉬운 단어부터 시작해요.':'새 문제 60% · 현재 복습 20% · 이전 등급 20%를 기준으로 해요. 이전 오답과 남은 문제를 섞고, 부족하면 새 문제로 채워요.'}</small>}
     <Toggle label="엄격하게 채점" note="대소문자와 구두점까지 확인해요." checked={p.prefs.strict} onChange={strict=>changePrefs({strict})}/>
    </div>}
    <div ref={summary} tabIndex={-1} className="preview stack tight" aria-live="polite">
      <strong>Lv. {c.level} · {levels[c.level-1]}{' · '+(effective.grade===null?'전체 수준':grades[effective.grade])}{group&&' · '+group.label}</strong>
      {notice&&<small className="scope-notice">{notice}</small>}
      {invalidSize?<p>1~200 사이의 정수를 입력하세요.</p>:!count?extra?null:<p>일치하는 문제가 없어요.{incompatible.length===c.types.length?' 문제 유형이나 단계를 조정해 보세요.':suggestions.length===0&&' 주제나 어휘 수준을 조정해 보세요.'}</p>:<>
       <p>새 표현 {preview.fresh}개 · 복습 {preview.reviews-(preview.previous??0)}개{!!preview.previous&&' · 이전 등급 '+preview.previous+'개'}</p>
       {count<c.size&&<small>조건에 맞는 {count}문제만 출제해요.</small>}
       {preview.replaced!==0&&<small>{preview.replaced<0?'복습':'신규'} {Math.abs(preview.replaced)}개를 {preview.replaced<0?'새 표현':'복습'}으로 대체했어요.</small>}
       {!c.size&&<small>조건에 맞는 {pool.length}개 표현을 반복 연습해요.</small>}
       {byType.length>1&&<details className="task-preview">
        <summary>
         <span>{c.size?'유형별 문제 수':'처음 '+count+'문제 구성'}
          {included<byType.length&&<small>{byType.length}종 중 {included}종 출제</small>}
         </span>
         <ChevronDown size={16} aria-hidden="true"/>
        </summary>
        <dl>{byType.map(({type,count:n})=><div key={type}>
         <dt>{taskLabel(type)}</dt><dd>{n}개</dd>
        </div>)}</dl>
        {included<byType.length&&<small>{c.size?'문제 수와 복습 일정에 따라 일부 유형이 빠질 수 있어요.':'이후에도 선택한 유형을 번갈아 연습해요.'}</small>}
       </details>}
       {unavailable.length>0&&<small>출제 불가 · {unavailable.map(taskLabel).join(', ')}</small>}
      </>}
      {extra&&<div className="preview-option">
       <small>{count?'':'이 조건에는 검증된 문제가 없어요. '}{extra.all?'전체 수준에서 검증된 표현 ':extras+'까지 포함하면 '}{extra.total.toLocaleString('ko-KR')}개를 연습할 수 있어요.</small>
       <button type="button" className="text-action accent" onClick={()=>change(extra.all?{access:'verified',allGrades:true}:{access:'preview',allGrades:all})}>{extra.all?'범위 넓히기':optional?.pending?'검토 중인 자료까지 연습':'직접 추가한 표현까지 연습'} <ChevronRight size={16}/></button>
      </div>}
      {applied&&!invalidSize&&<div className="applied-suggestion spread"><small>{applied.label} 적용</small>
       <button className="text-action accent" onClick={()=>change(applied.change)}>되돌리기</button></div>}
      {suggestions.length>0&&<div className="suggestions">
       <small>조건 하나만 바꿔 볼까요?</small>
       {suggestions.map(s=><button key={s.label} type="button" className="spread" onClick={()=>apply(s)}>
        <span>{s.label}</span><span>{s.count}{c.size?'문제':'개 표현'} <ChevronRight size={15}/></span>
       </button>)}
      </div>}
    </div>
    <div className="learn-actions" ref={actions}>
     <button type="button" className="secondary learn-jump" onClick={jump}>
      {atSettings?<><ArrowUp size={17}/>학습 단계</>:<><SlidersHorizontal size={17}/>{!count&&!invalidSize?'조건 보기':'문제 수'}</>}
     </button>
     <div className="launchbar"><button className="primary" disabled={!count||invalidSize} onClick={play}>
      {!!count&&!invalidSize&&<Play size={17} fill="currentColor"/>}
      {invalidSize?'문제 수를 확인해 주세요':!count?'조건을 변경해 주세요':!c.size?'무제한 시작하기':count+'문제 시작하기'}
     </button></div>
    </div>
   </section>
  </aside>
 </div>
}
