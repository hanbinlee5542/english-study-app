import {useMemo,useState} from 'react'
import {Check,ChevronDown,GraduationCap,Play,SlidersHorizontal, Sparkles, ChevronRight,Infinity as InfinityIcon} from 'lucide-react'
import {useApp} from '../app'
import {grades,levels,taskLabel,taskTypes,type Config,type Task,topics,initialConfig} from '../domain/model'
import {filterItems,plan,suggested,useable} from '../domain/plan'
import {suggestChanges,type Suggestion} from '../domain/suggestions'
import { Toggle } from './primitives'
const examples=['coffee','a cup of coffee','I like coffee.','I drink coffee every morning.','I usually drink coffee before work.','I skipped coffee today because I was late.','I left home too late to make coffee, so I bought a cup on my way to work.','Although I usually make coffee at home, I stopped at a café this morning because I had run out of beans.']
export function Learn(){
 const {profile:p,bank,progress,changePrefs,start,setOverlay,route,active,go}=useApp()
 const c=p.prefs.config
 const [open,setOpen]=useState(route.id==='settings')
 const [ownSize,setOwnSize]=useState(![5,10,20,0].includes(c.size))
 const [sizeValue,setSize]=useState(String(c.size||10))
 const [undo,setUndo]=useState<{change:Partial<Config>,expected:string,label:string}>()
 const change=(fields:Partial<Config>)=>{
  setUndo(undefined)
  changePrefs({config:{...c,...fields}})
 }
 function apply(suggestion:Suggestion){
   const config={...c,...suggestion.change}
   setUndo({change:c,expected:JSON.stringify(config),label:suggestion.label})
   changePrefs({config})
 }
 const pool=useMemo(()=>filterItems(bank,c),[bank,c])
 const estimate=p.prefs.assessed??1
 const preview=useMemo(()=>plan({pool,progress,meta:p.meta,types:c.types,size:c.size,ratio:c.review,grade:c.grade??estimate,scope:c}),[pool,progress,p.meta,c,estimate])
 const count=preview.rows.length
 const desc=c.topic||c.query||levels[c.level-1]
 const setLevel=(level:number)=>{
   const matches=bank.filter(i=>i.level===level)
   const keep=c.types.filter(t=>matches.some(i=>useable(i,t)))
   change({level,types:keep.length?keep:[...new Set(suggested(level))]})
 }
 const toggle=(type:Task)=>{
  const types=c.types.includes(type)?c.types.filter(t=>t!==type):[...c.types,type]
  if(types.length)change({types})
 }
 const invalidSize=ownSize&&(!Number.isInteger(+sizeValue)||+sizeValue<1||+sizeValue>200)
 const suggestions=useMemo(()=>invalidSize?[]:suggestChanges(bank,c,count),[bank,c,count,invalidSize])
 const applied=undo&&undo.expected===JSON.stringify(c)?undo:undefined
 const unavailable=c.types.filter(t=>!pool.some(i=>useable(i,t)))
 const play=()=>{
  if(count&&!invalidSize)start(desc+' 학습',preview.rows,c.size?undefined:c)
 }
 return <div className="columns">
  <div className="stack loose">
   {active.length>0&&<div className="paper pad">
    <h2>이어서 학습하기</h2>
    {active.map(s=><button key={s.id} className="link-row" onClick={()=>go('study',s.id)}><Play size={18}/><span>{s.title}<small>{s.queue.slice(0,s.cursor).filter(q=>!q.retry).length}문제 완료</small></span><ChevronRight size={18}/></button>)}
   </div>}
   <section>
    <div className="section-heading"><h2>학습 단계</h2><button className="text-action accent" onClick={()=>setOverlay({type:'diagnosis'})}><GraduationCap size={18}/> 실력 진단</button></div>
    <div className="levels">{levels.map((label,i)=><button className="paper level" key={label} aria-pressed={c.level===i+1} onClick={()=>setLevel(i+1)}>
     <span className="level-no">Lv. {i+1}</span><strong>{label}</strong>
     <span className="indicator">{c.level===i+1&&<Check size={14} strokeWidth={3}/>}</span>
    </button>)}</div>
    <div className="example"><span>예시</span><span lang="en">{examples[c.level-1]}</span></div>
   </section>
   <section className="paper pad stack">
    <div className="spread"><h2>문제 유형</h2><button className="text-action accent" onClick={()=>change({types:[...new Set(suggested(c.level))]})}><Sparkles size={15}/> 추천 구성</button></div>
    <div className="chips">{taskTypes.map(t=>{
      const enabled=bank.some(i=>i.level===c.level&&useable(i,t))
      return <button key={t} disabled={!enabled} aria-pressed={c.types.includes(t)} onClick={()=>toggle(t)}>{c.types.includes(t)&&<Check size={15}/>}{taskLabel(t)}</button>
    })}</div>
    <p className="sub">이 단계에서 가능한 유형을 여러 개 선택할 수 있어요. 그림 묘사는 3~4단계에서 제공해요.</p>
   </section>
   <section className="paper pad stack">
    <h2>학습 주제</h2>
    <div className="chips">{['',...topics].map(t=><button key={t} aria-pressed={c.topic===t} onClick={()=>change({topic:t})}>{t||'전체 랜덤'}</button>)}</div>
    <input value={c.query} type="search" onChange={e=>change({query:e.target.value})} aria-label="주제 직접 입력" placeholder="주제나 단어로 검색해 보세요" maxLength={80}/>
   </section>
  </div>
  <aside className="stack panel-side">
   <section className="paper pad stack">
    <div className="spread"><h2>학습 설정</h2><button className="text-action" onClick={()=>{setUndo(undefined);changePrefs({config:initialConfig});setOwnSize(false);go('learn')}}>초기화</button></div>
    <div className="stack tight"><h3>문제 수</h3>
    <div className="chips">{[5,10,20,0].map(n=><button key={n} aria-pressed={!ownSize&&c.size===n} onClick={()=>{setOwnSize(false);change({size:n})}}>{n?n+'개':<><InfinityIcon size={16}/>무제한</>}</button>)}
    <button aria-pressed={ownSize} onClick={()=>{setOwnSize(true);setSize(String(c.size||10));change({size:c.size||10})}}>직접 입력</button></div>
    {ownSize&&<input min={1} max={200} type="number" placeholder="1~200" aria-label="문제 수" value={sizeValue} onChange={e=>{setSize(e.target.value);if(+e.target.value>0&&+e.target.value<=200&&Number.isInteger(+e.target.value))change({size:+e.target.value})}}/>}
    </div>
    <hr/>
    <button className="spread expand" aria-expanded={open} onClick={()=>setOpen(!open)}><SlidersHorizontal size={18}/>세부 설정<ChevronDown size={18}/></button>
    {open&&<div className="stack">
     <label>어휘 수준<select value={c.grade??-1} onChange={e=>change({grade:+e.target.value<0?null:+e.target.value})}>
       <option value={-1}>자동 추천 ({grades[estimate]})</option>{grades.map((g,i)=><option key={g} value={i}>{g}</option>)}
     </select></label>
     <label>복습 비율<select value={c.review} onChange={e=>change({review:+e.target.value})}><option value={-1}>자동 조절 (기본 40%)</option>{Array.from({length:11},(_,i)=><option value={i*10} key={i}>{i*10}%</option>)}</select></label>
     <Toggle label="엄격하게 채점" note="대소문자와 구두점까지 확인해요." checked={p.prefs.strict} onChange={strict=>changePrefs({strict})}/>
    </div>}
    <div className="preview stack tight" aria-live="polite">
      <strong>Lv. {c.level} · {levels[c.level-1]}{c.grade!==null&&' · '+grades[c.grade]}</strong>
      {invalidSize?<p>1~200 사이의 정수를 입력하세요.</p>:!count?<p>일치하는 문제가 없어요.{suggestions.length===0&&' 주제나 어휘 수준을 조정해 보세요.'}</p>:<>
       <p>새 표현 {preview.fresh}개 · 복습 {preview.reviews}개</p>
       {count<c.size&&<small>조건에 맞는 {count}문제만 출제해요.</small>}
       {preview.replaced!==0&&<small>{preview.replaced<0?'복습':'신규'} {Math.abs(preview.replaced)}개를 {preview.replaced<0?'새 표현':'복습'}으로 대체했어요.</small>}
       {!c.size&&<small>조건에 맞는 {pool.length}개 표현을 반복 연습해요.</small>}
       {unavailable.length>0&&<small>출제 불가 · {unavailable.map(taskLabel).join(', ')}</small>}
      </>}
      {applied&&!invalidSize&&<div className="applied-suggestion spread"><small>{applied.label} 적용</small>
       <button className="text-action accent" onClick={()=>change(applied.change)}>되돌리기</button></div>}
      {suggestions.length>0&&<div className="suggestions">
       <small>조건 하나만 바꿔 볼까요?</small>
       {suggestions.map(s=><button key={s.label} type="button" className="spread" onClick={()=>apply(s)}>
        <span>{s.label}</span><span>{s.count}{c.size?'문제':'개 표현'} <ChevronRight size={15}/></span>
       </button>)}
      </div>}
    </div>
    <div className="launchbar"><button className="primary" disabled={!count||invalidSize} onClick={play}><Play size={17} fill="currentColor"/>{!count?'조건을 변경해 주세요':!c.size?'무제한 시작하기':count+'문제 시작하기'}</button></div>
   </section>
  </aside>
 </div>
}
