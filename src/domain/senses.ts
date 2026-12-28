import type {Attempt, Config, Item, Meta, Sense} from './model'
import {canStudy} from './validation'
import {recordedSense} from './legacySenses'
import {inSubtopic,subtopics} from '../content/subtopics'
import {exactStudyMatch,matchesStudyText} from './search'

/** Keep one headword ID. A question retains the gloss in use when it was created. */
export function inSense(item:Item,gloss?:string):Item{
 if(!gloss||gloss===item.ko)return item
 const sense=item.senses?.find(s=>s.ko===gloss)
 return sense?{...item,priorGrade:undefined,band:undefined,alt:undefined,related:undefined,tip:undefined,variants:undefined,...sense}:item
}

// Apply defaults only when reading history. New searches and fresh questions
// still use the dictionary's current topic and grade ordering.
export function recordedItem(item:Item,sense?:string){
 return inSense(item,recordedSense(item.id,sense))
}

export function remembersSense(item:Item){
 return !!item.senses?.length||item.level<=2&&!!item.ko&&(item.id.startsWith('base-')||item.id.startsWith('phrase:'))
}

export function senseSnapshot(item:Item){
 return remembersSense(item)?{sense:item.ko}:{}
}

export function savedItem(item:Item,meta?:Meta){
 if(!item.senses?.length||!meta?.saved)return item
 const gloss=recordedSense(item.id,meta.sense)
 const match=item.senses.find(s=>s.ko===gloss)??item.senses[0]
 return inSense(item,match.ko)
}
export function isSavedSense(item:Item,meta?:Meta){
 return !!meta?.saved&&savedItem(item,meta).ko===item.ko
}
export function bookmark(item:Item){
 return {saved:true,...senseSnapshot(item)}
}
export function favoriteChange(item:Item,meta?:Meta){
 return {favorite:!meta?.favorite,...(!meta?.saved&&!meta?.favorite?bookmark(item):{})}
}

export function allMeanings(item:Item){
 return item.senses?.flatMap(s=>[s.ko,...s.meanings])??[item.ko,...(item.meanings??[])]
}

export type SenseScope=Pick<Config,'topic'|'grade'|'query'|'queryExact'|'access'>
type Condition=Pick<Config,'topic'|'grade'|'queryExact'|'access'>
function matches(s:Item|Sense,item:Item,config:Condition,query:string){
 if(config.grade!==null&&s.grade!==config.grade)return false
 if(config.topic){
  const group=subtopics.get(config.topic)
  const parent=group?.parent??config.topic
  if(s.topic!==parent&&!s.topics?.includes(parent))return false
  if(group&&!inSubtopic(group,item,s))return false
 }
 return matchesStudyText(item,s,query,config.queryExact)&&canStudy(inSense(item,s.ko),config.access)
}
export function matchingSenses(item:Item,config:Condition,query:string){
 const choices=item.senses?.filter(s=>matches(s,item,config,query))??[]
 if(query&&choices.length>1&&!config.queryExact){
  // The exact gloss or verb form outranks incidental matches in examples.
  const exact=choices.filter(s=>exactStudyMatch(item,s,query))
  if(exact.length)return exact
 }
 return choices
}
export function forTopic(item:Item,config:Condition,query:string):Item|undefined{
 if(!item.senses?.length)return matches(item,item,config,query)?item:undefined
 const first=matchingSenses(item,config,query)[0]
 if(first)return inSense(item,first.ko)
}

// The headword still has one schedule per skill. Between scheduled reviews,
// let other meanings within the selected topic and grade come up as well.
export function nextSense(item:Item,choices:Sense[],estimate:number|null|undefined,meta?:Meta,history:Attempt[]=[]){
 if(!choices.length)return item
 const primary=recordedSense(item.id)??item.senses?.[0].ko
 const latest=history.at(-1)
 const prior=latest?.sense??primary
 const preferred=latest?.rating===1?prior:meta?.saved?meta.sense??primary:undefined
 const seen=new Map<string,number>()
 for(const a of history)seen.set(a.sense??primary??item.ko,a.time)
 const distance=(s:Sense)=>estimate==null?0:Math.abs(s.grade-estimate)
 const order=(s:Sense)=>s.ko===preferred&&(!seen.has(s.ko)||latest?.rating===1)?0:!seen.has(s.ko)?1:2
 const ranked=[...choices].sort((a,b)=>order(a)-order(b)||(seen.get(a.ko)??0)-(seen.get(b.ko)??0)||distance(a)-distance(b))
 return inSense(item,ranked[0].ko)
}
