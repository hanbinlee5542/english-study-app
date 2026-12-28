import {canStudy,type Access} from './validation'
import {verifiedBank} from './recommendation'
import {editionOf} from './editions'
import { type Item,type Question,type Config,type Task,type Meta,uid,skillOf } from './model'
import { type Track } from './progress'
import {diverseFresh} from './selection'
import {gradeLimit} from '../beta/edition'
import {pickOptions,chooseForTest,dictationCue} from './catalog'
import {forTopic,inSense,matchingSenses,nextSense,senseSnapshot} from './senses'
import {coursePlan,type Planning} from './promotionPlan'
import {recordedSense} from './legacySenses'
import {manuallyCompleted} from './manualMastery'
import {chooseBlank} from './blank'
import { asWords } from './normalize'
import {searchText} from './search'
import {hasPicture} from '../content/pictureNames'
import {automaticMix,needsMic,rotation,suggested,useable} from './taskSupport'
export {suggested,useable} from './taskSupport'

export function shuffle<T>(input:T[]){
 const out=input.slice()
 for(let i=out.length-1;i>0;--i){
   const j=Math.floor(Math.random()*(i+1))
   ;[out[i],out[j]]=[out[j],out[i]]
 }
 return out
}
export function filterItems(items:Item[],config:Config,meta?:Record<string,Meta>){
 const search=searchText(config.query)
 const pool:Item[]=[]
 for(const item of items){
  if(item.level!==config.level)continue
  let projected=forTopic(item,config,search)
  if(projected&&meta&&manuallyCompleted(meta,projected)){
   const other=matchingSenses(item,config,search).find(s=>!manuallyCompleted(meta,inSense(item,s.ko)))
   projected=other&&inSense(item,other.ko)
  }
  if(projected&&config.types.some(type=>useable(projected,type)))pool.push(projected)
 }
 return pool
}
function prompt(item:Item,type:Task,retry:number){
 const personal=item.id.startsWith('user-')?{en:item.en,ko:item.ko}:undefined
 const edition=editionOf(item)
 return {id:uid(),item:item.id,...(edition?{edition}:{}),...(personal?{personal}:{}),...senseSnapshot(item),type,retry}
}
export function question(item:Item,type:Task,bank:Item[],retry=0,previousGap?:number,gapLength?:number,access?:Access):Question{
 if(!canStudy(item,access))throw Error('지금은 이 표현으로 새 문제를 만들 수 없어요.')
 const parts=asWords(item.en)
 const words=type==='order'?shuffle(parts.map((_,i)=>i)):[]
 if(words.length>1&&words.every((v,i)=>v===i))words.push(words.shift()!)
 const blank=type==='blank'?chooseBlank(item,parts,previousGap===undefined?undefined:{gap:previousGap,...(gapLength?{gapLength}:{})}):{gap:0}
 const choices=['choice','listen'].includes(type)?pickOptions(item,access==='verified'?verifiedBank(bank,item.grade):bank,type==='listen'):[]
 if(['choice','listen'].includes(type)&&choices.length!==4)throw new Error('보기 네 개를 만들 수 없어요. 다른 유형을 골라 주세요.')
 const cue=type==='dictate'?dictationCue(item,bank):undefined
 return {...prompt(item,type,retry),...(cue?{cue}:{}),choices,words,...blank}
}
// Only the particular meaning the learner deliberately reopened is exempt.
// This flag is never inherited by an automatic retry.
export function practiceQuestion(q:Question,item:Item,meta:Record<string,Meta>):Question{
 return manuallyCompleted(meta,item)?{...q,practiceCompleted:true}:q
}
export type StudyPlan={rows:{item:Item,type:Task,gap?:number,gapLength?:number,bridge?:true}[],fresh:number,reviews:number,previous?:number,available?:number,adjusted:boolean,replaced:number,scheduled:number}

export function plan(options:Planning):StudyPlan{
 const cfg=options.scope
 if(options.types.some(needsMic)&&(options.recommended||cfg?.focus||cfg?.manualTypes===false)){
  const allowed=options.types.filter(t=>!needsMic(t))
  options={...options,types:allowed.length?allowed:suggested(cfg?.level??options.pool[0]?.level??1)}
 }
 const course=coursePlan(options)
 if(course)return course
 const {pool,types,size,ratio,progress,meta,grade,recommended=false,now=Date.now(),scope,prior=[]}=options
 const source=new Map<string,Item>()
 const allowed=new Map<string,Set<string>>()
 const query=searchText(scope?.query??'')
 for(const i of pool){
   if(!scope||!i.senses?.length){
    if(canStudy(i,scope?.access)&&(scope?.grade==null||i.grade===scope.grade)&&!manuallyCompleted(meta,i))source.set(i.id,i)
    continue
   }
   const choices=matchingSenses(i,scope,query).filter(s=>!meta[i.id]||!manuallyCompleted(meta,inSense(i,s.ko)))
   if(!choices.length)continue
   allowed.set(i.id,new Set(choices.map(s=>s.ko)))
   source.set(i.id,nextSense(i,choices,grade,meta[i.id],progress.history.get(i.id)))
 }
 const target=size||10
 const due:Track[]=[]
 const seen=new Set<string>()
 const dueTypes=new Map<string,Task>()
 const selection=(item:Item)=>types.filter(t=>useable(item,t))
 for(const entry of progress.due(now)){
   const i=source.get(entry.item)
   if(!i||seen.has(i.id))continue
   const previous=recordedSense(i.id,entry.attempts.at(-1)?.sense)??i.senses?.[0]?.ko
   if(previous&&manuallyCompleted(meta,inSense(i,previous)))continue
   if(previous&&allowed.has(i.id)&&!allowed.get(i.id)!.has(previous))continue
   const possible=recommended&&!needsMic(entry.last)&&useable(i,entry.last)?[entry.last]:selection(i).filter(t=>skillOf[t]===entry.skill)
   if(!possible.length)continue
   if(previous&&(scope||recommended))source.set(i.id,inSense(i,previous))
   due.push(entry)
   dueTypes.set(i.id,possible.includes(entry.last)?entry.last:possible[0])
   seen.add(i.id)
 }
 const rank=(i:Item)=>(meta[i.id]?.known?20:0)+(grade==null?0:Math.abs(i.grade-grade))
 // A review of another sense should not turn a newly introduced word into
 // a review in the verified track. Keep the shared skill schedule intact.
 const studied=(i:Item)=>{
  const history=progress.history.get(i.id)
  if(!history)return false
  if(scope?.access!=='verified'||!i.senses)return true
  return history.some(a=>(recordedSense(i.id,a.sense)??i.senses![0].ko)===i.ko)
 }
 const buckets=new Map<number,Item[]>(),other:Item[]=[]
 for(const i of source.values()){
  if(seen.has(i.id)||!types.some(t=>useable(i,t)))continue
  if(studied(i)){other.push(i);continue}
  const priority=rank(i)
  if(!buckets.has(priority))buckets.set(priority,[])
  buckets.get(priority)!.push(i)
 }
 const fresh=diverseFresh(buckets,target,source,progress.all)
 other.sort((a,b)=>Number(!!meta[a.id]?.known)-Number(!!meta[b.id]?.known)||progress.history.get(a.id)!.at(-1)!.time-progress.history.get(b.id)!.at(-1)!.time)
 const review=[...due.map(t=>source.get(t.item)!),...other]
 const overdue=due.filter(t=>t.card.due.getTime()<now-86400000).length
 const expected=Math.round(target*(ratio===-1?(overdue>=target?.8:overdue>=target/2?.6:.4):ratio/100))
 const nr=Math.min(review.length,Math.max(expected,target-fresh.length))
 const nf=Math.min(fresh.length,target-nr)
 const selected=shuffle([...review.slice(0,nr),...fresh.slice(0,nf)])
 const scheduled=selected.flatMap(i=>dueTypes.has(i.id)?[dueTypes.get(i.id)!]:[])
 const take=rotation(types,prior,scheduled)
 const free=selected.filter(i=>!dueTypes.has(i.id))
 const hasPictures=types.includes('describe')
 const chosen=new Set(selected.map(i=>i.id))
 // Hold picture prompts for their own turns. Extra pictures can only replace
 // a flexible slot of the same kind (new or review), never a scheduled review.
 const extra=hasPictures?shuffle([...source.values()].filter(i=>hasPicture(i.picture)&&!chosen.has(i.id)&&!dueTypes.has(i.id)))
    .sort((a,b)=>rank(a)-rank(b)):[]
 if(hasPictures)free.sort((a,b)=>Number(hasPicture(a.picture))-Number(hasPicture(b.picture)))
 const rows=selected.map(item=>{
   const fixed=dueTypes.get(item.id)
   if(fixed)return {item,type:fixed}
   let substitute=-1
   const type=take(t=>{
     if(free.some(i=>useable(i,t)))return true
     if(t!=='describe')return false
     substitute=extra.findIndex(p=>free.some(i=>studied(i)===studied(p)))
     return substitute>=0
   })
   if(!type)throw new Error('이 조건으로 출제할 수 있는 유형이 없어요.')
   if(type==='describe'&&substitute>=0){
     const [picture]=extra.splice(substitute,1)
     free.splice(free.findLastIndex(i=>studied(i)===studied(picture)),1)
     return {item:picture,type}
   }
   const index=free.findIndex(i=>useable(i,type))
   return {item:free.splice(index,1)[0],type}
 })
 const replaced=nr>expected?nr-expected:Math.min(0,target-expected-nf)
 return {rows,fresh:nf,reviews:nr,scheduled:Math.min(nr,due.length),replaced,adjusted:nr!==expected||rows.length!==target}
}
export function testQuestion(bank:Item[],grade:number,used:string[]):Question{
 const selected=chooseForTest(bank,Math.min(gradeLimit,grade),new Set(used),gradeLimit)
 if(!selected)throw new Error('진단에 쓸 단어가 부족해요.')
 let choices=pickOptions(selected,verifiedBank(bank,selected.grade))
 // The small offline starter has only three primary words for some grades.
 // In the adaptive test only, keep the target and widen distractors to the
 // nearest available verified grades. Never cross the edition's ceiling.
 if(!choices.length){
  const options=verifiedBank(bank,selected.grade).filter(i=>i.level===1)
  for(let distance=1;distance<=gradeLimit&&!choices.length;distance++){
   for(const other of [selected.grade-distance,selected.grade+distance]){
    if(other>=0&&other<=gradeLimit)options.push(...verifiedBank(bank,other).filter(i=>i.level===1))
   }
   choices=pickOptions(selected,options)
  }
 }
 if(choices.length!==4)throw Error('진단에 쓸 보기가 부족해요. 학습 자료를 다시 받아 주세요.')
 return {...prompt(selected,'choice',0),choices,words:[],gap:0}
}
export const recommendedTypes=(level:number):Task[]=>level===1?['choice','spelling','meaning']:level===2?['choice','order','blank','spelling']:['choice','blank','order','write']

export function courseTypes(c:Config){
 if(c.types.some(needsMic)&&automaticMix(c))return suggested(c.level)
 const original=recommendedTypes(c.level)
 const manual=c.manualTypes??(original.length!==c.types.length||!original.every((t,i)=>c.types[i]===t))
 return !manual&&!c.size&&c.review===-1&&!c.topic&&!c.query.trim()?suggested(c.level):c.types
}

// A custom choice remains explicit when switching to an incompatible level.
// Older profiles only stored the list, so keep any non-default selection.
export function typesForLevel(config:Config,level:number){
 const defaults=recommendedTypes(config.level)
 const isDefault=defaults.length===config.types.length&&defaults.every((t,n)=>t===config.types[n])
 const manual=!automaticMix(config)&&(config.manualTypes??!isDefault)
 const balanced=config.types.includes('listen')
 return {level,types:manual?config.types:balanced?suggested(level):recommendedTypes(level),manualTypes:manual}
}
