import {Check,ChevronDown,ArrowRight} from 'lucide-react'
import {useApp} from '../app'
import {grades,levels,skills,type Config,type Session,initialConfig} from '../domain/model'
import {filterItems,plan,suggested} from '../domain/plan'
import {type Promotion,meetsTarget,promotionFor,rateText} from '../domain/promotion'
import {gradeLimit} from '../beta/edition'
import {next} from '../domain/session'
import '../styles/promotion.css'

const number=(v:number)=>v.toLocaleString('ko-KR')

function usePromotionPractice(){
 const {profile,bank,progress,start,notify,active,go,update}=useApp()
 return (course:Promotion)=>{
  const {level,grade,current}=course
  const remaining=current.units.size-current.seen.size
  const pending=remaining&&active.find(s=>s.criteria?.focus==='remaining'&&s.criteria.level===level&&s.criteria.grade===grade&&
    s.queue.slice(s.cursor+Number(!!s.submitted)).every(q=>!current.seen.has(course.keyFor(q)??'')))
  if(pending&&(pending.cursor+Number(!!pending.submitted)<pending.queue.length||pending.total<(pending.criteria?.remainingTotal??0))){
   const submitted=pending.submitted
   if(submitted)update(p=>next(p,pending.id,submitted,bank))
   go('study',pending.id)
   return
  }
  const config:Config={...initialConfig,grade,level,access:'verified',types:suggested(level),autoGrade:false,
    ...(remaining?{focus:'remaining',remainingTotal:remaining,size:Math.min(20,remaining)}:{focus:'boost'})}
  const {rows}=plan({bank,pool:filterItems(bank,config),scope:config,progress,meta:profile.meta,
   types:config.types,size:config.size,ratio:-1,grade})
  if(!rows.length){notify('남은 항목이 없어요. 승급 현황을 다시 확인해 주세요.');return}
  start(levels[level-1]+' · '+grades[grade]+(remaining?' 남은 문제':' 영역 보충'),rows,config)
 }
}

export function PromotionCard({course,limited}:{course:Promotion,limited:boolean}){
 const launch=usePromotionPractice()
 const {level,grade,current}=course
 const {units,seen,areas}=current
 const remaining=units.size-seen.size
 const unmet=areas.filter(a=>!meetsTarget(a))
 const done=!!current.passedAt
 if(!units.size)return null
 return <div className="paper promotion" key={level+'-'+grade}>
  <details open={!remaining&&!done||undefined} className="promotion-main">
   <summary>
    <span><strong>승급 현황</strong> <span className="promotion-label">{levels[level-1]} · {grades[grade]}</span></span>
    <ChevronDown size={18} aria-hidden="true"/>
   </summary>
   <div className="promotion-detail">
    {areas.map(area=><div key={area.skill} className="promotion-area">
     <span>{skills[area.skill]}</span>
     <span>{area.latest.size<area.minimum?'최소 '+area.latest.size+'/'+area.minimum+'개':number(area.correct)+'/'+number(area.latest.size)+'개 정답'}</span>
     <strong>{rateText(area.correct,area.latest.size)}{meetsTarget(area)&&<Check aria-label="달성" size={15}/>}</strong>
    </div>)}
    <p>모두 한 번씩 풀고 각 영역에서 95% 이상 맞히면 {grade===gradeLimit?'이 단계를 마쳐요.':grades[grade+1]+'으로 올라가요.'}</p>
    <details className="promotion-info">
     <summary>승급 기준 자세히 보기</summary>
     <p>영역마다 서로 다른 뜻이나 문장을 최소 20개씩 풀어요. 20개 미만인 영역은 전부 풀면 돼요.</p>
     <p>항목별 최근 풀이에서 힌트 없이 맞힌 답을 세요. 재도전, 진단, 직접 확인은 제외해요. 입력으로 바꾸면 실제로 푼 영역에 반영돼요.</p>
     {!!remaining&&<p>남은 문제만 풀 때는 틀려도 한 번씩만 나와요. 직접 암기 완료하고 아직 풀지 않은 뜻도 연습할 수 있어요.</p>}
    </details>
   </div>
  </details>
  <div className="promotion-count"><span><b>{number(seen.size)}</b> / {number(units.size)}개 풀이 완료</span><strong>{rateText(seen.size,units.size)}</strong></div>
  <progress max={units.size} value={seen.size} aria-label="전체 풀이 진도"/>
  {done?<p className="promotion-success"><Check size={16}/>{grades[grade]} 완료</p>:<>
   {!remaining&&<p>{unmet.map(a=>skills[a.skill]).join(' · ')} 영역을 더 연습해 보세요.</p>}
   {limited&&<p>승급 연습은 {levels[level-1]} · {grades[grade]} 전체에서 출제해요.</p>}
   <button className="text-action accent" onClick={()=>launch(course)}>
    {remaining?'남은 '+number(remaining)+'개만 풀기':'부족한 영역 보충하기'}<ArrowRight size={16}/>
   </button>
  </>}
 </div>
}

export function PromotionResult({session}:{session:Session}){
 const {bank,progress,profile}=useApp()
 const launch=usePromotionPractice()
 const config=session.criteria
 if(!config||config.access!=='verified'||config.grade==null)return null
 const course=promotionFor(bank,progress,config.level,profile.prefs.assessed)
 const record=course.records[config.grade]
 const earned=record.passedAt
 if(earned?.session===session.id){
  const heading=record.grade===gradeLimit?'C2 완료!':course.grade>record.grade?grades[record.grade+1]+' 승급!':grades[record.grade]+' 완료!'
  return <p className="promotion-success"><Check size={17}/>{levels[config.level-1]} · {heading}</p>
 }
 if(!record.units.size||record.seen.size!==record.units.size||record.passedAt||course.grade!==record.grade)return null
 const missing=record.areas.filter(a=>!meetsTarget(a)).map(a=>skills[a.skill])
 return <button className="text-action accent" onClick={()=>launch(course)}>{missing.join(' · ')} 보충하기 <ArrowRight size={16}/></button>
}
