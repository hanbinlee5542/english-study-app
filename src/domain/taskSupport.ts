import {type Item,type Task,type Question} from './model'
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

// Only tasks with an automatically scored outcome can establish a skill.
// Picture descriptions depend on self assessment.
export const suggested=(level:number):Task[]=>level===1?['choice','spelling','listen','speak']:
 level===2?['choice','spelling','listen','speak','order','blank']:['choice','write','listen','speak','blank','order']
