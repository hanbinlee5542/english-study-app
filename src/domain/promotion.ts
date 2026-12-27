import {gradeLimit} from '../beta/edition'
import {grades,skillOf,type Attempt,type Item,type Question} from './model'
import {type Progress,first,independent} from './progress'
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
export const meetsTarget=(area:Area)=>area.latest.size>=area.minimum&&area.correct*100>=95*area.latest.size
export const rateText=(n:number,total:number)=>{
 if(!total)return '–'
 const raw=n*100/total
 const rounded=Math.round(raw*10)/10
 const value=raw<95&&rounded>=95?94.9:raw<100&&rounded>=100?99.9:rounded
 return value.toLocaleString('ko-KR')+'%'
}
export type GradeRecord={
 level:number
 grade:number
 units:Map<string,Item>
 areas:Area[]
 seen:Set<string>
 errors:Map<string,Map<number,Attempt>>
 passedAt?:Attempt
}

type Catalogue={
 units:Map<string,Item>[]
 available:Map<number,number>[]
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
  const counts=available[item.grade]
  // All words and sentences support understanding, listening and speaking.
  // Phrases only support sentence tasks when a blank/order can be made.
  for(const skill of new Set(types.filter(t=>useable(item,t)).map(t=>skillOf[t]))){
   counts.set(skill,(counts.get(skill)??0)+1)
  }
 }
 const value={units,byId,aliases,available}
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

const snapshots=new WeakMap<Catalogue,WeakMap<Progress,GradeRecord[]>>()
function replay(catalogue:Catalogue,progress:Progress,level:number){
 let cache=snapshots.get(catalogue)
 if(!cache){cache=new WeakMap();snapshots.set(catalogue,cache)}
 const saved=cache.get(progress)
 if(saved)return saved
 const records:GradeRecord[]=catalogue.units.map((units,grade)=>({
  level,grade,units,seen:new Set<string>(),errors:new Map(),
  areas:[...catalogue.available[grade]].sort(([a],[b])=>a-b).map(([skill,available])=>({
   skill,available,minimum:Math.min(20,available),latest:new Map(),correct:0
  }))
 }))
 // Reconstruct promotions from deduplicated attempts in chronological order.
 // No independent grade counter can be overwritten by another device's prefs.
 for(const a of progress.all){
  if(!first(a)||a.result==='self')continue
  const key=keyFor(catalogue,a)
  if(!key)continue
  const record=records.find(r=>r.units.has(key))
  if(!record)continue
  const skill=skillOf[a.type]
  const area=record.areas.find(s=>s.skill===skill)
  // Speech still covers the attempted meaning. It contributes neither a
  // required score nor an automatic remediation obligation.
  if(!area&&!needsMic(a.type))continue
  record.seen.add(key)
  if(area){
   const prior=area.latest.get(key)
   if(prior&&independent(prior))area.correct--
   area.latest.set(key,a)
   if(independent(a))area.correct++
   if(a.result==='wrong'||a.result==='revealed'){
    let errors=record.errors.get(key)
    if(!errors){errors=new Map();record.errors.set(key,errors)}
    errors.set(skill,a)
   }
  }
  if(!record.passedAt&&record.seen.size===record.units.size&&record.areas.every(meetsTarget)){
   record.passedAt=a
  }
 }
 cache.set(progress,records)
 return records
}

export function promotionFor(bank:Item[],progress:Progress,level:number,assessed:number|null=null,selected:number|null=null){
 const catalogue=catalogueFor(bank,level)
 const records=replay(catalogue,progress,level)
 // A selection is shared as a starting point, never as an upper bound.
 // Resolve the track from this level's ledger. Never write a promotion back
 // into the common preference, which would advance unrelated levels.
 function track(from:number){
  const firstGrade=Math.min(from,gradeLimit)
  const start=records.find(r=>r.grade>=firstGrade&&r.units.size)?.grade??firstGrade
  let grade=start
  while(grade<gradeLimit&&records[grade].passedAt&&records[grade+1].units.size)grade++
  return {start,grade}
 }
 const automatic=track(assessed??0)
 const {start,grade}=selected===null?automatic:track(selected)
 return {level,grade,start,selected,advanced:grade>start,automaticGrade:automatic.grade,manual:selected!==null,
  current:records[grade],records,keyFor:(row:Logged)=>keyFor(catalogue,row)}
}
