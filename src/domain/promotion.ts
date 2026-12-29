import {answerPolicy} from './courseRecords'
import {gradeLimit} from '../beta/edition'
import {grades,skillOf,type Attempt,type Item,type Question,type Profile,type Decision} from './model'
import {combineDecisions,isReviewSlot,reassessment} from './promotionDecisions'
import {type Progress,first,independent,buildProgress} from './progress'
import {inSense} from './senses'
import {recordedSense} from './legacySenses'
import {receipts,canStudy,unitKey} from './validation'
import {needsMic,suggested,useable} from './taskSupport'

export type Area={
 skill:number
 available:number
 minimum:number
 latest:Map<string,Attempt>
 correct:number
}
export const areaMinimum=(available:number)=>Math.min(available,Math.max(20,Math.ceil(available*3/10)))
export const coverageMinimum=(grade:number,available:number)=>grade>=2&&grade<6?Math.ceil(available*9/10):available
export const meetsTarget=(area:Area)=>area.latest.size>=area.minimum&&area.correct*10>=9*area.latest.size
export const rateText=(n:number,total:number)=>{
 if(!total)return '–'
 const raw=n*100/total
 const rounded=Math.round(raw*10)/10
 const value=raw<90&&rounded>=90?89.9:raw<100&&rounded>=100?99.9:rounded
 return value.toLocaleString('ko-KR')+'%'
}
export type GradeRecord={
 level:number
 grade:number
 units:Map<string,Item>
 areas:Area[]
 seen:Set<string>
 errors:Map<string,Map<number,Attempt>>
 required:number
 priorTotal:number
 priorSeen:number
 eligibleAt?:Attempt
 passedAt?:Attempt
}

type Catalogue={
 units:Map<string,Item>[]
 available:Map<number,number>[]
 priorAvailable:Map<number,number>[]
 priorKeys:Map<string,number>
 gradeByKey:Map<string,number>
 byId:Map<string,Item>
 aliases:Map<string,string>
}
const catalogues=new WeakMap<Item[],{length:number,tail?:Item,verified:number,levels:Map<number,Catalogue>}>()

// Match the validation ledger. Old spellings of the very same definition
// keep their public IDs and examples but only advance coverage once.
function definition(item:Item){
 const normal=(s:string)=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/[ ,?!~.·()…]/g,'')
 return JSON.stringify([normal(item.en),item.pos,...new Set([item.ko,...item.meanings??[]].map(normal).sort())])
}
function catalogueFor(bank:Item[],level:number){
 let cache=catalogues.get(bank)
 if(!cache||cache.length!==bank.length||cache.tail!==bank.at(-1)||cache.verified!==receipts.size){
  cache={length:bank.length,tail:bank.at(-1),verified:receipts.size,levels:new Map()}
  catalogues.set(bank,cache)
 }
 const saved=cache.levels.get(level)
 if(saved)return saved
 const units=grades.map(()=>new Map<string,Item>())
 const byId=new Map<string,Item>(),aliases=new Map<string,string>()
 const entries:Item[]=[]
 for(const base of bank){
  if(base.level!==level||base.id.startsWith('user-'))continue
  byId.set(base.id,base)
  for(const s of base.senses??[base]){
   if(s.grade>gradeLimit)continue
   const item=inSense(base,s.ko)
   if(canStudy(item,'verified'))entries.push(item)
  }
 }
 const definitions=new Map<string,string>()
 const available=grades.map(()=>new Map<number,number>())
 const types=suggested(level)
 const priorAvailable=grades.map(()=>new Map<number,number>())
 const priorKeys=new Map<string,number>(),gradeByKey=new Map<string,number>()
 for(const item of entries.sort((a,b)=>a.grade-b.grade)){
  const key=unitKey(item)
  if(units[item.grade].has(key))continue
  if(level===1){
   const group=definition(item)
   const original=definitions.get(group)
   if(original){aliases.set(key,original);continue}
   definitions.set(group,key)
  }
  units[item.grade].set(key,item)
  gradeByKey.set(key,item.grade)
  const before=item.priorGrade===undefined?item.grade:item.priorGrade
  if(before!==null)priorKeys.set(key,before)
  const counts=available[item.grade]
  // All words and sentences support understanding, listening and speaking.
  // Phrases only support sentence tasks when a blank/order can be made.
  for(const skill of new Set(types.filter(t=>useable(item,t)).map(t=>skillOf[t]))){
   counts.set(skill,(counts.get(skill)??0)+1)
   if(before!==null){
    const prev=priorAvailable[before]
    prev.set(skill,(prev.get(skill)??0)+1)
   }
  }
 }
 const value={units,byId,aliases,available,priorAvailable,priorKeys,gradeByKey}
 cache.levels.set(level,value)
 return value
}

export type Promotion=ReturnType<typeof promotionFor>
type Logged=Pick<Attempt|Question,'item'|'sense'>
function keyFor({byId,aliases}:Catalogue,record:Logged){
 const base=byId.get(record.item)
 if(!base)return
 const sense=recordedSense(record.item,record.sense)??base.senses?.[0]?.ko??base.ko
 const raw=base.level<=2&&!base.pattern?base.id+'|'+sense:unitKey(base)
 return aliases.get(raw)??raw
}

type Replay={records:GradeRecord[],bridge:number,carried:Map<number,Set<string>>,legacyPassed:Set<number>}
const snapshots=new WeakMap<Catalogue,WeakMap<Progress,Replay>>()

function areas(counts:Map<number,number>,old=false):Area[]{
 return [...counts].sort(([a],[b])=>a-b).map(([skill,available])=>({
  skill,available,minimum:old?Math.min(20,available):areaMinimum(available),latest:new Map(),correct:0
 }))
}
function score(area:Area,key:string,a:Attempt){
 const prior=area.latest.get(key)
 if(prior&&independent(prior))area.correct--
 area.latest.set(key,a)
 if(independent(a))area.correct++
}
function replay(catalogue:Catalogue,progress:Progress,level:number):Replay{
 let cache=snapshots.get(catalogue)
 if(!cache){cache=new WeakMap();snapshots.set(catalogue,cache)}
 const saved=cache.get(progress)
 if(saved)return saved
 const records:GradeRecord[]=catalogue.units.map((units,grade)=>({
  level,grade,units,seen:new Set<string>(),errors:new Map(),areas:areas(catalogue.available[grade]),
  priorTotal:0,priorSeen:0,required:coverageMinimum(grade,units.size)
 }))
 for(const grade of catalogue.priorKeys.values())records[grade].priorTotal++
 const previous=catalogue.priorAvailable.map(counts=>({areas:areas(counts,true),seen:new Set<string>()}))
 const carried=new Map<number,Set<string>>(),legacyPassed=new Set<number>()
 const commitments=progress.decisions.filter(d=>d.level===level&&d.choice==='advance')
 for(const d of commitments){
  if(d.grade<2)continue
  const remaining=carried.get(d.grade)??new Set<string>()
  for(const key of d.carry)remaining.add(catalogue.aliases.get(key)??key)
  carried.set(d.grade,remaining)
 }
 const previousDue=(g:number)=>[...carried].some(([grade,keys])=>grade<g&&keys.size)
 const qualifies=(r:GradeRecord)=>r.units.size>0&&r.seen.size>=r.required&&r.areas.every(meetsTarget)&&!previousDue(r.grade)
 let bridge=0
 const anchors=new Map(commitments.map(d=>[d.anchor,d.grade]))
 for(const a of progress.all){
  if(!first(a)||a.result==='self')continue
  const key=keyFor(catalogue,a)
  if(!key)continue
  const grade=catalogue.gradeByKey.get(key)
  if(grade===undefined)continue
  const record=records[grade]
  const skill=skillOf[a.type]
  const area=record.areas.find(s=>s.skill===skill)
  if(!area&&!needsMic(a.type))continue
  const policy=answerPolicy(a)
  if(policy==='bridge')bridge++
  record.seen.add(key)
  if(area){
   score(area,key,a)
   if(a.result==='wrong'||a.result==='revealed'){
    let errors=record.errors.get(key)
    if(!errors){errors=new Map();record.errors.set(key,errors)}
    errors.set(skill,a)
   }
  }
  // Replay only the original roster and pre-update answers against v1.1.2
  // thresholds. A newly eligible user must always opt in, even with 100%.
  const prior=catalogue.priorKeys.get(key)
  if(prior!==undefined&&!policy){
   const old=previous[prior], then=records[prior]
   old.seen.add(key)
   then.priorSeen=old.seen.size
   const part=old.areas.find(s=>s.skill===skill)
   if(part)score(part,key,a)
   // Count the original A1 practice after a legacy Pre-A1 graduation,
   // even when a familiar sense has since moved to another grade.
   if(level===1&&prior===1&&legacyPassed.has(0))bridge++
   if(!legacyPassed.has(prior)&&then.priorTotal>0&&old.seen.size===then.priorTotal&&
    old.areas.every(s=>s.latest.size>=s.minimum&&s.correct*100>=95*s.latest.size)){
    then.passedAt??=a
    legacyPassed.add(prior)
   }
  }
  const pass=anchors.get(a.id)
  // An actual Pre-A1 word choice after reassessment is the moment to
  // celebrate. Earlier A1 practice still counts towards the first 100.
  if(level===1&&pass===0)records[0].passedAt=a
  else if(pass!==undefined)records[pass].passedAt??=a
  // A carried item can be the last prerequisite on any device. The
  // attempt belongs to its original grade, including when it was wrong.
  let cleared=false
  for(const remaining of carried.values()){
   if(remaining.delete(key)&&!remaining.size)cleared=true
  }
  for(const r of cleared?records:[record]){
   if(!qualifies(r)){r.eligibleAt=undefined;continue}
   r.eligibleAt??=a
   if(r.grade===6)r.passedAt??=a
  }
 }
 const result={records,bridge,carried,legacyPassed}
 cache.set(progress,result)
 return result
}

export function promotionFor(bank:Item[],progress:Progress,level:number,assessed:number|null=null,selected:number|null=null){
 const catalogue=catalogueFor(bank,level)
 const {records:history,bridge,carried,legacyPassed}=replay(catalogue,progress,level)
 const decisions=progress.decisions.filter(d=>d.level===level)
 const review=level===1?reassessment(decisions.find(d=>d.start===0&&d.grade===0)):undefined
 // Keep the replay cache and all scores intact. Only this account's old
 // Pre-A1 word pass is set aside until an explicit advance replaces the slot.
 const records=review?[{...history[0],passedAt:undefined},...history.slice(1)]:history
 // Never substitute the preference for a per-level achievement. Start paths
 // keep a choice made at a higher manual grade from skipping another step.
 function track(from:number){
  const firstGrade=Math.min(from,gradeLimit)
  const start=records.find(r=>r.grade>=firstGrade&&r.units.size)?.grade??firstGrade
  let grade=start
  while(grade<gradeLimit&&records[grade+1].units.size){
   // An explicit choice may be anchored to an old 90% result. Only
   // the old roster and its own 95% rule earned a legacy promotion.
   const inherited=legacyPassed.has(grade)&&!(review&&grade===0)
   if(!inherited&&!decisions.some(d=>d.start===start&&d.grade===grade&&d.choice==='advance'))break
   grade++
  }
  return {start,grade}
 }
 const automatic=track(assessed??0)
 const {start,grade}=selected===null?automatic:track(selected)
 const current=records[grade]
 const carry=[...carried].filter(([g,keys])=>g<grade&&keys.size).sort(([a],[b])=>a-b)
 const due=carry.reduce((n,[,keys])=>n+keys.size,0)
 const decision=decisions.find(d=>d.start===start&&d.grade===grade)
 const canAdvance=grade<gradeLimit&&!!records[grade+1]?.units.size&&!due&&!!current.eligibleAt
 const complete=grade===6&&!due&&!!current.passedAt
 const entered=level===1&&start===0&&grade===1
 return {level,grade,start,selected,advanced:grade>start,automaticGrade:automatic.grade,manual:selected!==null,
  current,records,carry,carried,due,canAdvance,complete,reassessing:!!review&&grade===0,
  deferred:decision?.choice==='stay'&&(!isReviewSlot(decision)||review==='deferred'),
  bridge:entered?Math.min(100,bridge):undefined,keyFor:(row:Logged)=>keyFor(catalogue,row)}
}

export function decidePromotion(profile:Profile,bank:Item[],target:Pick<Promotion,'level'|'start'|'grade'>,
 choice:Decision['choice'],at=Date.now()):Profile{
 const {prefs}=profile
 const progress=buildProgress(profile.attempts,prefs.decisions)
 const course=promotionFor(bank,progress,target.level,prefs.assessed,prefs.config.grade)
 if(course.grade!==target.grade||course.start!==target.start||!course.canAdvance||!course.current.eligibleAt)return profile
 if(choice==='stay'&&course.deferred)return profile
 const {level,start,grade,current}=course
 const carry=choice==='advance'&&grade>=2?[...current.units.keys()].filter(k=>!current.seen.has(k)).sort():[]
 const assigned=choice==='stay'&&course.reassessing?progress.decisions.find(d=>reassessment(d)==='assigned'):undefined
 const anchor=assigned?assigned.anchor+':stay':course.current.eligibleAt.id
 const d:Decision={level,start,grade,choice,at,anchor,carry}
 const decisions=combineDecisions(prefs.decisions,[d])
 return {...profile,prefs:{...prefs,updated:Math.max(prefs.updated,at),decisions}}
}
