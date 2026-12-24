import type {Item} from '../domain/model'
import splitRules from './separable.txt?raw'
import {adjacentExpression,phraseMatches,type Match} from './phrases'
export {actionFor,phraseFor,setAction,indexPhrases,setPhraseForms} from './phrases'

const adjectives=new WeakMap<Item,{offset:number;words:string[]}>()
export function setAdjectives(item:Item,offset:number,phrase:string){
 adjectives.set(item,{offset,words:phrase.split(' ')})
}
export function adjectiveAt(item:Item,index:number){
 const slot=adjectives.get(item)
 return slot?.words[index-slot.offset]
}

const objects=new Map<string,Map<string,string>>()
const standalone=new Set('me us you him her them it that this some an the a half ten'.split(' '))
const determiners=new Set('a an the this these that those my your our his her its their'.split(' '))
let maxObjectSize=0
export const separableRules=splitRules.split(/\r?\n/).flatMap(row=>{
 if(!row||row.startsWith('#'))return []
 const [phrase,gloss,nouns]=row.split('|')
 const entries=objects.get(phrase)??new Map<string,string>()
 objects.set(phrase,entries)
 return nouns.split(';').map(noun=>{
  if(!noun||entries.has(noun))throw Error('Invalid separable expression '+phrase+' / '+noun)
  entries.set(noun,gloss)
  maxObjectSize=Math.max(maxObjectSize,noun.split(' ').length)
  return {phrase,gloss,noun}
 })
})

/** Only accept a reviewed object, never an arbitrary gap between a verb and a particle. */
export function expressionAt(words:string[],index:number):Match|undefined{
 const rules=phraseMatches(words[index])
 if(!rules)return
 const adjacent=adjacentExpression(words,index)
 if(adjacent)return adjacent
 for(const {entry,parts} of rules){
  const allowed=objects.get(entry.en)
  if(!allowed||parts.length!==2)continue
  const limit=Math.min(index+maxObjectSize+2,words.length-1)
  for(let end=index+2;end<=limit;end++){
   if(words[end]!==parts[1])continue
   const object=words.slice(index+1,end)
   const exact=allowed.get(object.join(' '))
   const gloss=exact??(object.length>1&&determiners.has(object[0])&&!standalone.has(object[1])?allowed.get(object.slice(1).join(' ')):undefined)
   if(gloss!==undefined)return {entry,parts:words.slice(index,end+1),separated:true,gloss:gloss||undefined}
  }
 }
}
