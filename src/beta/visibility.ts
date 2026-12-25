import type {Item,Profile,Question,Session} from '../domain/model'
import {recordedSense} from '../domain/legacySenses'
import {issuedEdition,validEdition} from '../domain/editions'
import {inSense} from '../domain/senses'
import {gradeLimit} from './edition'

// A missing saved meaning can never open a different sense of the same
// word. A user-created card belongs to its writer, not the public bank.
export function visibleMeaning(item:Item|undefined,sense?:string){
 if(!item)return false
 if(item.id.startsWith('user-')||item.level>2)return true
 const selected=recordedSense(item.id,sense)
 return !selected||selected===item.ko||!!item.senses?.some(s=>s.ko===selected)
}

function filter<T>(rows:Record<string,T>,include:(value:T,key:string)=>boolean){
 const entries=Object.entries(rows)
 const result=entries.filter(([key,value])=>include(value,key))
 return entries.length===result.length?rows:Object.fromEntries(result)
}

const answers=new WeakMap<Map<string,Item>,Set<string>>()
function optionValues(items:Map<string,Item>){
 let values=answers.get(items)
 if(values)return values
 values=new Set<string>()
 for(const item of items.values()){
  for(const sense of item.senses??[item])values.add(sense.ko)
 }
 answers.set(items,values)
 return values
}

export function issuedHere(q:Question,items:Map<string,Item>){
 const item=items.get(q.item)
 if(!item||!visibleMeaning(item,q.sense)||!validEdition(q,item))return false
 const original=inSense(issuedEdition(item,q),q.sense)
 return !q.choices.length||q.choices.every(value=>value===original.ko||value===q.personal?.ko||optionValues(items).has(value))
}

// A mixed set can contain hidden distractors, hints or an old endless pool.
// Keep the exact queue and attempts in storage and in the sync stream. Only
// offer the set once all questions and their original choices can be shown.
export function releaseView(p:Profile,items:Map<string,Item>,limit=gradeLimit):Profile{
 const {config,assessed}=p.prefs
 const cleanGrade=(g:number|null)=>g!==null&&g>limit?null:g
 const prefs=config.allGrades||config.access==='preview'||cleanGrade(config.grade)!==config.grade||cleanGrade(assessed)!==assessed
  ?{...p.prefs,assessed:cleanGrade(assessed),config:{...config,...(config.allGrades?{allGrades:false}:{}),access:'verified' as const,grade:cleanGrade(config.grade)}}:p.prefs
 const sessions=filter(p.sessions,(s:Session)=>
  (s.mode!=='test'||s.estimate<=limit)&&
  (s.criteria?.grade==null||s.criteria.grade<=limit)&&
  s.pool.every(id=>visibleMeaning(items.get(id),s.poolSenses?.[id]))&&
  s.queue.every(q=>issuedHere(q,items)))
 const meta=filter(p.meta,(m,id)=>id.startsWith('user-')||visibleMeaning(items.get(id),m.sense))
 const attempts=filter(p.attempts,a=>visibleMeaning(items.get(a.item),a.sense))
 const conflicts=filter(p.conflicts,c=>Object.hasOwn(meta,c.item)&&visibleMeaning(items.get(c.item),c.version.sense))
 return {...p,prefs,meta,attempts,sessions,conflicts}
}
