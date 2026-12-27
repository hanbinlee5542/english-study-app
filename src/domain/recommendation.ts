import type {Config,Item,Profile} from './model'
import {manuallyCompleted} from './manualMastery'
import {inSense} from './senses'
import {canStudy,materialState} from './validation'

export const targetGrade=(config:Config,assessed:number|null)=>config.grade??assessed??0

// A lesson can widen the grade range independently of access to pending
// material. Legacy preview settings searched every grade if none was selected.
export function acrossGrades(c:Config){
 return c.grade===null&&(c.allGrades??c.access==='preview')
}

// Home, quick lessons and the daily expression always use the target grade.
// Only the lesson builder explicitly asks for a broader range.
export function studyConfig(config:Config,assessed:number|null,preview=false,all=preview&&config.allGrades!==false):Config{
 return {...config,access:preview?'preview':'verified',grade:all?config.grade:targetGrade(config,assessed)}
}

// A saved headword may have a different review status for each sense. A known
// exclusion must not enable preview, even if it is the only extra entry.
export function optionalMaterial(bank:Item[],level:number,grade:number|null){
 let pending=false,personal=false
 for(const item of bank){
  if(item.level!==level)continue
  for(const sense of item.senses??[item]){
   if(grade!==null&&sense.grade!==grade)continue
   const status=materialState(inSense(item,sense.ko))
   if(status==='pending')pending=true
   if(status==='personal')personal=true
   if(pending&&personal)break
  }
  if(pending&&personal)break
 }
 return {pending,personal}
}

const indexes=new WeakMap<Item[],Map<number,{length:number,tail?:Item,items:Item[]}>>()

// Distractors can use a different topic within the grade, but must have their
// own approved sense. The full dictionary remains available for pronunciation.
export function verifiedBank(bank:Item[],grade:number):Item[]{
 let dictionary=indexes.get(bank)
 if(!dictionary){dictionary=new Map();indexes.set(bank,dictionary)}
 const current=dictionary.get(grade)
 if(current&&current.length===bank.length&&current.tail===bank.at(-1))return current.items
 const items:Item[]=[]
 for(const item of bank){
  if(item.id.startsWith('user-'))continue
  for(const s of item.senses??[item]){
   if(s.grade!==grade)continue
   const chosen=inSense(item,s.ko)
   if(canStudy(chosen,'verified'))items.push(chosen)
  }
 }
 dictionary.set(grade,{items,length:bank.length,tail:bank.at(-1)})
 return items
}

export function dailyExpression(bank:Item[],grade:number,now:Date,meta?:Profile['meta']){
 const items=verifiedBank(bank,grade).filter(item=>!meta||!manuallyCompleted(meta,item))
 const simple=items.filter(i=>i.level===3&&i.tip)
 const extras=simple.length?simple:items.filter(i=>i.level>1&&i.tip)
 const pool=extras.length?extras:items
 const seed=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000
 return pool[seed%pool.length] as Item|undefined
}
