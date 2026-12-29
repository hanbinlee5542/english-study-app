import {useState} from 'react'
import {Check,ChevronDown,ArrowRight,PartyPopper} from 'lucide-react'
import {Dialog} from './primitives'
import {lessonScope} from '../domain/courseRecords'
import {afterPromotion} from '../domain/lessonQueue'
import {useApp} from '../app'
import {grades,levels,skills,type Config,type Session,initialConfig} from '../domain/model'
import {filterItems,plan,suggested} from '../domain/plan'
import {type Promotion,decidePromotion,meetsTarget,promotionFor,rateText} from '../domain/promotion'
import {gradeLimit} from '../beta/edition'
import {next} from '../domain/session'
import '../styles/promotion.css'

const number=(v:number)=>v.toLocaleString('ko-KR')

function usePromotionPractice(){
 const {profile,bank,progress,start,notify,active,go,update}=useApp()
 return (course:Promotion,action:'remaining'|'carry'|'boost'='remaining',grade=course.grade)=>{
  const {level}=course
  const current=course.records[grade]
  const carried=course.carried.get(grade)
  const remaining=action==='carry'?carried?.size??0:action==='boost'?0:current.units.size-current.seen.size
  const pending=remaining&&active.find(s=>lessonScope(s)?.focus===action&&s.criteria?.level===level&&s.criteria.grade===grade&&
    s.queue.slice(s.cursor+Number(!!s.submitted)).every(q=>action==='carry'?carried?.has(course.keyFor(q)??''):!current.seen.has(course.keyFor(q)??'')))
  if(pending&&(pending.cursor+Number(!!pending.submitted)<pending.queue.length||pending.total<(pending.criteria?.remainingTotal??0))){
   const submitted=pending.submitted
   if(submitted)update(p=>next(p,pending.id,submitted,bank))
   go('study',pending.id)
   return
  }
  const config:Config={...initialConfig,grade,level,access:'verified',types:suggested(level),autoGrade:false,
    origin:course.start,...(remaining?{focus:action,remainingTotal:remaining,size:Math.min(20,remaining)}:{focus:'boost'})}
  const {rows}=plan({bank,pool:filterItems(bank,config),scope:config,progress,meta:profile.meta,
   types:config.types,size:config.size,ratio:-1,grade})
  if(!rows.length){notify('남은 항목이 없어요. 승급 현황을 다시 확인해 주세요.');return}
  start(levels[level-1]+' · '+grades[grade]+(remaining?' 남은 문제':' 영역 보충'),rows,config)
 }
}

export function PromotionDialog({course,finish}:{course:Promotion,finish:()=>void}){
 const {bank,importRecords,notify}=useApp()
 const [busy,setBusy]=useState(false)
 const {level,grade,current}=course
 const target=grades[grade+1]
 const remaining=current.units.size-current.seen.size
 async function save(advance:boolean){
  if(busy)return
  setBusy(true)
  let changed=false
  try{
   // Use the latest local revision under the same IDB write lock as the choice.
   await importRecords(p=>{
    const next=decidePromotion(p,bank,course,advance?'advance':'stay')
    changed=next!==p
    return changed&&advance?afterPromotion(next,level,grade):next
   })
   if(!changed)notify('진도가 바뀌었어요. 최신 승급 현황을 확인해 주세요.')
   else notify(advance?levels[level-1]+' · '+grades[grade]+' → '+target+' 승급을 축하해요!':
    '현재 등급에서 더 연습해요. 승급 현황에서 나중에 선택할 수 있어요.')
   finish()
  }catch{
   setBusy(false)
   notify('선택을 저장하지 못했어요. 저장 공간과 동기화 상태를 확인해 주세요.')
  }
 }
 return <Dialog title={levels[level-1]+' 학습을 '+target+'으로 올릴까요?'} close={()=>save(false)} busy={busy}>
  <div className="stack">
   <p>{grades[grade]}에서 {number(current.units.size)}개 중 {number(current.seen.size)}개를 풀었어요.</p>
   <strong>{current.areas.map(a=>skills[a.skill]+' '+rateText(a.correct,a.latest.size)).join(' · ')}</strong>
   <p>{remaining?target+'에서 남은 '+number(remaining)+'개를 이어서 풀어요.':'새 등급에서도 틀렸던 문제를 복습할 수 있어요.'}</p>
   <button className="primary" disabled={busy} onClick={()=>save(true)}>예, {target}으로 올라갈게요</button>
   <button className="secondary" disabled={busy} onClick={()=>save(false)}>아니요, 더 연습할게요</button>
  </div>
 </Dialog>
}

export function PromotionCard({course,limited}:{course:Promotion,limited:boolean}){
 const launch=usePromotionPractice()
 const [offer,setOffer]=useState<Promotion>()
 const {level,grade,current}=course
 const {units,seen,areas}=current
 const remaining=units.size-seen.size
 const unmet=areas.filter(a=>!meetsTarget(a))
 const done=course.complete
 const minimumRemaining=Math.max(0,current.required-seen.size)
 if(!units.size)return course.manual?<div className="paper promotion">
  <strong>승급 현황</strong> <span className="promotion-label">{levels[level-1]} · {grades[grade]}</span>
  <p>직접 선택한 수준에는 이 단계의 문제가 없어요. 다른 단계나 어휘 수준을 골라 주세요.</p>
 </div>:null
 return <div className="paper promotion" key={level+'-'+grade}>
  <details open={!minimumRemaining&&!done||undefined} className="promotion-main">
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
    <p>전체 {current.required===units.size?'100%':'90% 이상'}와 영역별 최소량을 채우고 각 영역에서 90% 이상 맞히면 {grade===gradeLimit?'이 등급을 마쳐요.':grades[grade+1]+' 승급을 선택할 수 있어요.'}</p>
    <p>말하기는 선택 연습이에요. 풀면 진도에 포함되고, 건너뛰어도 승급할 수 있어요.</p>
    <details className="promotion-info">
     <summary>승급 기준 자세히 보기</summary>
     <p>각 영역에서 출제 가능한 서로 다른 뜻이나 문장의 30% 이상을 풀어요. 소수점은 올리고 최소 20개, 20개 미만이면 전부예요. 한 번 풀면 전체 진도에도 포함돼요.</p>
     <p>A2부터 C1까지 승급할 때 남긴 문제는 다음 등급에서 모두 한 번씩 풀어요.</p>
     <p>항목별 최근 풀이에서 힌트 없이 맞힌 답을 세요. 재도전, 진단, 직접 확인은 제외해요. 입력으로 바꾸면 실제로 푼 영역에 반영돼요.</p>
     {!!remaining&&<p>남은 문제만 풀 때는 틀려도 한 번씩만 나와요. 직접 암기 완료하고 아직 풀지 않은 뜻도 연습할 수 있어요.</p>}
    </details>
   </div>
  </details>
  {course.reassessing?<small>이전에 푼 단어도 진도에 포함돼요. 새 기준을 채우면 A1 승급을 선택할 수 있어요.</small>:course.selected!==null&&<small>
   {course.start!==course.selected?'이 단계는 '+grades[course.start]+'부터 자료가 있어요. ':''}
   {course.advanced?'직접 선택한 '+grades[course.selected]+'부터 현재 '+grades[grade]+'까지 올라왔어요.':
    '직접 선택한 시작 등급은 '+grades[course.selected]+'입니다. 단계마다 따로 승급해요.'}
  </small>}
  <div className="promotion-count"><span><b>{number(seen.size)}</b> / {number(units.size)}개 풀이 완료</span><strong>{rateText(seen.size,units.size)}</strong></div>
  <progress max={units.size} value={seen.size} aria-label="전체 풀이 진도"/>
  {current.priorTotal>0&&current.priorTotal!==units.size&&current.priorSeen>0&&
   <small>자료 변경 전 {number(current.priorSeen)} / {number(current.priorTotal)}개 · 지금까지 푼 기록은 그대로예요.</small>}
  {course.carry.map(([from,keys])=><button key={from} className="text-action accent" onClick={()=>launch(course,'carry',from)}>
   {grades[from]}에서 남은 {number(keys.size)}개 풀기 <ArrowRight size={16}/>
  </button>)}
  {done?<p className="promotion-success"><Check size={16}/>{grades[grade]} 완료</p>:<>
   {course.canAdvance?<button className="primary" onClick={()=>setOffer(course)}>{grades[grade+1]} 승급 선택하기 <ArrowRight size={16}/></button>:
    minimumRemaining?<p>전체 진도 기준까지 {number(minimumRemaining)}개 남았어요.</p>:
    !!unmet.length&&<p>{unmet.map(a=>skills[a.skill]).join(' · ')} 영역을 더 연습해 보세요.</p>}
   {limited&&<p>승급 연습은 {levels[level-1]} · {grades[grade]} 전체에서 출제해요.</p>}
   {!!remaining&&<button className="text-action accent" onClick={()=>launch(course)}>
    남은 {number(remaining)}개만 풀기 <ArrowRight size={16}/>
   </button>}
   {(!minimumRemaining||!remaining)&&!!unmet.length&&<button className="text-action accent" onClick={()=>launch(course,'boost')}>
    부족한 영역 보충하기 <ArrowRight size={16}/>
   </button>}
  </>}
  {offer&&<PromotionDialog course={offer} finish={()=>setOffer(undefined)}/>}
 </div>
}

export function PromotionNotice({level,answer}:{level:number,answer:string}){
 const {bank,progress,profile:{prefs}}=useApp()
 const course=promotionFor(bank,progress,level,prefs.assessed,prefs.config.grade)
 const {current}=course
 if(!course.canAdvance&& !course.complete||current.eligibleAt?.id!==answer)return null
 return <div className="promotion-notice" role="status" aria-atomic="true">
  <PartyPopper size={24} aria-hidden="true"/>
  <div><strong>{course.complete?'C2 학습을 마쳤어요!':'승급 조건을 채웠어요!'}</strong>
   <span>{levels[level-1]} · {grades[current.grade]}{!course.complete&&(course.deferred?' · 승급 현황에서 선택해요.':' · 다음을 누르면 승급을 선택할 수 있어요.')}</span>
  </div>
 </div>
}

export function PromotionResult({session}:{session:Session}){
 const {bank,progress,profile}=useApp()
 const launch=usePromotionPractice()
 const config=session.criteria
 if(!config||config.access!=='verified'||config.grade==null)return null
 const course=promotionFor(bank,progress,config.level,profile.prefs.assessed,profile.prefs.config.grade)
 const record=course.records[config.grade]
 const earned=course.records.findLast(r=>r.passedAt?.session===session.id)
 if(earned&&earned.grade>=course.start&&(course.grade>earned.grade||course.complete)){
  const heading=earned.grade===gradeLimit?'C2 완료!':grades[earned.grade]+' → '+grades[earned.grade+1]+' 승급!'
  return <p className="promotion-success"><Check size={17}/>{levels[config.level-1]} · {heading}</p>
 }
 if(course.canAdvance)return <PromotionCard course={course} limited={false}/>
 if(!record.units.size||record.seen.size<record.required||course.grade!==record.grade||course.complete)return null
 const missing=record.areas.filter(a=>!meetsTarget(a)).map(a=>skills[a.skill])
 if(!missing.length)return null
 return <button className="text-action accent" onClick={()=>launch(course,'boost')}>{missing.join(' · ')} 보충하기 <ArrowRight size={16}/></button>
}
