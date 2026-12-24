import type {Config,Item} from './model'
import {inSense} from './senses'
import {canStudy} from './validation'

export const targetGrade=(config:Config,assessed:number|null)=>config.grade??assessed??0

// "Automatic" is an actual boundary for recommendations. Only a deliberate
// preview in the lesson builder can search across grades without one selected.
export function studyConfig(config:Config,assessed:number|null,preview=false):Config{
 return {...config,access:preview?'preview':'verified',grade:preview?config.grade:targetGrade(config,assessed)}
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

export function dailyExpression(bank:Item[],grade:number,now:Date){
 const items=verifiedBank(bank,grade)
 const simple=items.filter(i=>i.level===3&&i.tip)
 const extras=simple.length?simple:items.filter(i=>i.level>1&&i.tip)
 const pool=extras.length?extras:items
 const seed=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000
 return pool[seed%pool.length] as Item|undefined
}
