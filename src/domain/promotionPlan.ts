import {type Attempt,type Config,type Item,type Profile,type Question,skillOf,type Task} from './model'
import {type Area,meetsTarget,promotionFor} from './promotion'
import {independent,type Progress} from './progress'
import {unitKey} from './validation'
import {inSense,matchingSenses,type SenseScope} from './senses'
import {manuallyCompleted} from './manualMastery'
import {searchText} from './search'
import {rotation,useable} from './taskSupport'
import {diverseFresh} from './selection'
import {sample} from './catalog'
import {onBridge} from './courseRecords'
import {bridgePlan} from './bridgePlan'
import type {StudyPlan} from './plan'

export type CourseScope=SenseScope&Partial<Pick<Config,'level'|'focus'|'autoGrade'|'manualTypes'|'origin'>>
export type Planning={
 pool:Item[],types:Task[],size:number,ratio:number,progress:Progress,meta:Profile['meta'],
 grade?:number|null,now?:number,recommended?:boolean,scope?:CourseScope,prior?:Question[],
 bank?:Item[],reserved?:Question[]
}
type Row=StudyPlan['rows'][number]
type Priority=Row&{priority:number,time:number,scheduled?:boolean}

// When a course is short of evaluations, practise new item/skill pairs.
// For a low score, first repair a miss rather than collecting more attempts
// on the same already correct item.
function deficit(area:Area){
 return Math.max(0,area.minimum-area.latest.size,Math.ceil(area.latest.size*9/10)-area.correct)
}

export function coursePlan(options:Planning,skipBridge?:Set<string>):StudyPlan|undefined{
 const {bank,pool,scope,types,progress,meta,prior=[],reserved=[],now=Date.now()}=options
 const grade=scope?.grade
 const level=scope?.level??pool[0]?.level
 if(!level||grade==null||!scope||scope.access!=='verified'||
   options.ratio!==-1&&!scope.focus||!bank&&!options.recommended)return
 const stage=promotionFor(bank??pool,progress,level,null,scope.origin??grade)
 const record=stage.records[grade]
 if(!record)return
 const carryOnly=scope.focus==='carry'
 const onlyNew=scope.focus==='remaining'||carryOnly
 const boost=scope.focus==='boost'
 const target=options.size||10
 const query=searchText(scope.query)
 const narrowed=!!(query||scope.topic)
 const held=new Set([...(onlyNew?prior:reserved).map(stage.keyFor),...skipBridge??[]])
 const recent=new Set(prior.slice(-12).map(stage.keyFor))
 const keys=new Set<string>()
 const source=new Map<string,Item>()
 const fresh=new Map<number,Item[]>()
 const review:Item[]=[],untried:Item[]=[]
 // A saved carry decision identifies the old course and the precise
 // meaning. Its current spelling/meaning can now live in a different grade.
 const carriedItem=(key:string)=>stage.records.find(r=>r.units.has(key))?.units.get(key)
 for(const base of pool){
  if(base.level!==level)continue
  const senses=base.senses?.length?matchingSenses(base,scope,query):[base]
  for(const sense of senses){
   const item=inSense(base,sense.ko)
   const key=stage.keyFor({item:item.id,sense:item.ko})
   if(!key||keys.has(key)||held.has(key)||!record.units.has(key)||!types.some(t=>useable(item,t)))continue
   // Explicit practice of missing items can include a manually marked card.
   // Marking a card never creates a passing attempt on the learner's behalf.
   if(!scope.focus&&manuallyCompleted(meta,item))continue
   if(carryOnly&&!stage.carried.get(grade)?.has(key))continue
   keys.add(key)
   source.set(item.id,item)
   if(record.seen.has(key)){
    if(!onlyNew)review.push(item)
   }else if(boost)untried.push(item)
   else{
    const rank=(meta[item.id]?.known?10:0)+(grade===0&&!narrowed?(item.band??(level===1?1:2)):0)
    if(!fresh.has(rank))fresh.set(rank,[])
    fresh.get(rank)!.push(item)
   }
  }
 }
 // Keep the original carry button and any unfinished carry session usable.
 // Only that explicit action may draw outside the filtered grade here.
 if(carryOnly&&!narrowed)for(const key of stage.carried.get(grade)??[]){
  if(held.has(key)||keys.has(key)||record.units.has(key))continue
  const item=carriedItem(key)
  if(!item||!types.some(t=>useable(item,t)))continue
  keys.add(key)
  source.set(item.id,item)
  if(!fresh.has(0))fresh.set(0,[])
  fresh.get(0)!.push(item)
 }
 const freshPool=diverseFresh(fresh,target,source,progress.all)
 const tasks=[...new Set(types)]
 const keyOf=(item:Item)=>stage.keyFor({item:item.id,sense:item.ko})??unitKey(item)
 const match=(item:Item,skill:number,preferred?:Task)=>{
  const ok=(t:Task)=>skillOf[t]===skill&&useable(item,t)
  return preferred&&tasks.includes(preferred)&&ok(preferred)?preferred:tasks.find(ok)
 }
 const historical:Priority[]=[]
 if(!scope.focus&&scope.autoGrade!==false&&!narrowed){
  for(const previous of stage.records.slice(0,grade)){
   for(const [key,errors] of previous.errors){
    const item=previous.units.get(key)!
    if(held.has(key)||manuallyCompleted(meta,item))continue
    for(const [skill,miss] of errors){
     const type=match(item,skill,miss.type)
     if(!type)continue
     const latest=previous.areas.find(a=>a.skill===skill)!.latest.get(key)!
     const seenAgain=latest.time>(previous.passedAt?.time??miss.time)
     historical.push({item,type,priority:seenAgain?1:0,time:latest.time})
    }
   }
  }
 }
 const byPriority=(a:Priority,b:Priority)=>a.priority-b.priority||a.time-b.time
 historical.sort(byPriority)
 const used=new Set<string>()
 const unique=(row:Row)=>{
  const key=keyOf(row.item)
  if(used.has(key))return false
  used.add(key)
  return true
 }
 const history=historical.filter(unique)
 const missing:Row[]=[]
 if(!scope.focus&&scope.autoGrade!==false&&!narrowed){
  for(const [source,remaining] of stage.carried){
   if(source>=grade)continue
   for(const key of remaining){
    const item=carriedItem(key)
    if(!item||held.has(key)||manuallyCompleted(meta,item))continue
    const type=tasks.find(t=>useable(item,t))
    if(type&&unique({item,type}))missing.push({item,type})
   }
  }
 }
 const old:Row[]=[]
 // Split the two previous-grade seats. If one queue is empty the other fills both.
 for(let i=0;i<Math.max(history.length,missing.length);i++){
  if(missing[i])old.push(missing[i])
  if(history[i])old.push(history[i])
 }
 const full=record.seen.size>=record.required
 const gaps=record.areas.filter(a=>!meetsTarget(a)).sort((a,b)=>deficit(b)-deficit(a))
 const needsWork=boost||full&&!!gaps.length
 const reviews:Priority[]=[]
 const due=new Map<string,Attempt[]>()
 for(const track of progress.due(now)){
  const a=track.attempts.at(-1)!
  const key=stage.keyFor(a)
  if(!key||!keys.has(key))continue
  const list=due.get(key)??[]
  list.push(a)
  due.set(key,list)
 }
 for(const item of review){
  const key=keyOf(item)
  const scheduled=due.get(key)?.find(a=>match(item,skillOf[a.type],a.type))
  const previous=record.areas.flatMap(area=>area.latest.get(key)??[]).sort((a,b)=>b.time-a.time)
  let candidate:Priority|undefined
  if(needsWork){
   for(const area of gaps){
    const priorAnswer=area.latest.get(key)
    if(!priorAnswer&&area.latest.size>=area.minimum)continue
    if(priorAnswer&&independent(priorAnswer))continue
    const type=match(item,area.skill,priorAnswer?.type)
    if(!type)continue
    const priority=priorAnswer?0:1
    if(!candidate||candidate.priority>priority)candidate={item,type,priority,time:priorAnswer?.time??0}
   }
  }
  if(!candidate&&!boost){
   const last=previous.find(a=>match(item,skillOf[a.type],a.type))
   const dueOrLast=scheduled??last
   const type=dueOrLast&&match(item,skillOf[dueOrLast.type],dueOrLast.type)||tasks.find(t=>useable(item,t))
   if(!type)continue
   const priority=scheduled?2:last&&!independent(last)?3:4
   candidate={item,type,priority:priority+Number(recent.has(key))*3,time:dueOrLast?.time??0,scheduled:!!scheduled}
  }
  if(candidate)reviews.push(candidate)
 }
 // Small courses can reach 90% coverage before enough distinct items
 // exist for a required skill. When no seen item can fill the gap, draw
 // only unseen items that still count toward an unmet area minimum.
 if(boost&&!reviews.length&&untried.length){
  const need=gaps.map(area=>({skill:area.skill,left:area.minimum-area.latest.size}))
  const rows:Row[]=[]
  for(const item of untried){
   if(rows.length===target)break
   const gap=need.find(d=>d.left>0&&match(item,d.skill))
   if(!gap)continue
   rows.push({item,type:match(item,gap.skill)!})
   gap.left--
  }
  return {rows,fresh:rows.length,reviews:0,scheduled:0,available:keys.size,replaced:0,adjusted:rows.length!==target}
 }
 reviews.sort(byPriority)
 const bridgeIndex=(stage.bridge??100)+reserved.filter(q=>onBridge(q)&&!q.retry).length
 if(!skipBridge&&bridgeIndex<100&&grade===1&&!scope.focus&&scope.autoGrade!==false&&!narrowed&&!scope.manualTypes){
  const count=Math.min(100-bridgeIndex,target)
  const part=bridgePlan({course:stage,position:bridgeIndex,target:count,fresh:[...fresh.values()].flat(),
     reviews,old,held,meta,types:tasks,reserved})
  if(count>=target||part.rows.length<count)return part
  const rest=coursePlan({...options,size:target-count},new Set(part.rows.map(row=>keyOf(row.item))))
  if(!rest)return part
  return {...part,rows:part.rows.concat(rest.rows),fresh:part.fresh+rest.fresh,reviews:part.reviews+rest.reviews,
    scheduled:part.scheduled+rest.scheduled,previous:(part.previous??0)+(rest.previous??0),adjusted:part.adjusted||rest.adjusted}
 }
 // Two independent fifths. If either review pool runs short, give its
 // seats to fresh senses first. Do not shrink the new share for overdue work.
 const fifth=Math.max(missing.length&&target>=2?1:0,Math.floor(target/5))
 let nOld=Math.min(old.length,fifth)
 let nCurrent=Math.min(reviews.length,needsWork?target-nOld:fifth)
 const nNew=Math.min(freshPool.length,target-nOld-nCurrent)
 nCurrent=Math.min(reviews.length,target-nOld-nNew)
 nOld=Math.min(old.length,target-nCurrent-nNew)
 const current=reviews.slice(0,nCurrent)
 // On a narrow, verified search the very first answer can exhaust the
 // fresh pool. Continue rotating the selected types on subsequent refills.
 if(narrowed&&prior.length&&!needsWork){
  const turn=rotation(tasks,prior,current.filter(row=>row.scheduled).map(row=>row.type))
  for(const row of current)if(!row.scheduled)row.type=turn(t=>useable(row.item,t))??row.type
 }
 const back=old.slice(0,nOld)
 const counts=new Map(record.areas.map(area=>[area.skill,area.latest.size]))
 const typeCounts=new Map(tasks.map(t=>[t,0]))
 const note=(t:Task)=>typeCounts.set(t,(typeCounts.get(t)??0)+1)
 for(const q of prior)if(!q.retry)note(q.backup??q.type)
 for(const q of reserved){
  const key=stage.keyFor(q)
  const skill=skillOf[q.type]
  if(!q.retry&&key&&record.units.has(key)&&!record.areas.find(a=>a.skill===skill)?.latest.has(key)){
   counts.set(skill,(counts.get(skill)??0)+1)
  }
 }
 for(const row of current){
  const skill=skillOf[row.type]
  if(!record.areas.find(a=>a.skill===skill)?.latest.has(keyOf(row.item)))counts.set(skill,(counts.get(skill)??0)+1)
  note(row.type)
 }
 // Keep distinct coverage balanced across separate short lessons. A menu
 // with several task types in one area still counts as one area.
 const additions:Row[]=[]
 for(const item of freshPool.slice(0,nNew)){
  const possible=tasks.filter(t=>useable(item,t))
  const needs=(t:Task)=>(record.areas.find(a=>a.skill===skillOf[t])?.minimum??0)>(counts.get(skillOf[t])??0)
  const type=possible.sort((a,b)=>Number(needs(b))-Number(needs(a))||(counts.get(skillOf[a])??0)-(counts.get(skillOf[b])??0)||
    (typeCounts.get(a)??0)-(typeCounts.get(b)??0))[0]
  counts.set(skillOf[type],(counts.get(skillOf[type])??0)+1)
  note(type)
  additions.push({item,type})
 }
 const scheduled=current.filter(r=>r.scheduled).length
 const rows:Row[]=additions.slice()
 // Spread reviews through the lesson, leaving a first new prompt first.
 const checks=(needsWork?[...current,...back]:[...sample([...current,...back])]).map(({item,type})=>({item,type}))
 for(let i=0;i<checks.length;i++){
  const at=Math.ceil((i+1)*(nNew+checks.length)/checks.length)-1
  rows.splice(at,0,checks[i])
 }
 return {rows,available:keys.size,fresh:nNew,reviews:nCurrent+nOld,previous:nOld,scheduled,replaced:0,
  adjusted:rows.length!==target||nCurrent!==fifth||nOld!==fifth}
}
