import {type Item,type Task,type Question,type Config} from './model'
import {canStudy} from './validation'
import {asWords} from './normalize'
import {hasPicture} from '../content/pictureNames'

// Each occurrence gets a turn. Scheduled reviews consume their own slot.
export function rotation(types:Task[],prior:Question[],scheduled:Task[]){
 const turns=types.map((type,index)=>({type,next:index}))
 const take=(allowed:(type:Task)=>boolean)=>{
   let first:typeof turns[number]|undefined
   for(const entry of turns){
     if((!first||entry.next<first.next)&&allowed(entry.type))first=entry
   }
   if(first)first.next+=turns.length
   return first?.type
 }
 for(const q of prior)if(!q.retry)take(t=>t===(q.backup??q.type))
 for(const type of scheduled)take(t=>t===type)
 return take
}

export const useable=(item:Item,type:Task)=>{
 if(!canStudy(item))return false
 switch(type){
   case 'order':return asWords(item.en).length>=2
   case 'write':return item.level>=3
   case 'describe':return hasPicture(item.picture)
   case 'spelling':return item.level<=2
   case 'blank':return item.level>=2&&asWords(item.en).length>=2
   default:return true
 }
}

export const needsMic=(t:Task)=>t==='speak'||t==='repeat'

// Every recommended course and every required promotion skill is available
// without recording. Speech remains available through explicit practice.
export const suggested=(level:number):Task[]=>level===1?['choice','spelling','listen']:
 level===2?['choice','spelling','listen','order','blank']:['choice','write','listen','blank','order']

export function automaticMix(c:Pick<Config,'level'|'types'|'manualTypes'|'focus'>){
 if(c.focus||c.manualTypes===false)return true
 if(c.manualTypes===true)return false
 // Older recommended lists predate the manualTypes flag. Do not change a
 // custom combination just because it happens to contain a speaking task.
 const old=suggested(c.level)
 old.splice(3,0,'speak')
 return c.types.length===old.length&&old.every((type,n)=>c.types[n]===type)
}
