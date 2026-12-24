import type {Item} from '../domain/model'
import {readSeparable} from './separableRules'
import splitRules from './separable.txt?raw'
import {adjacentExpression,phraseMatches,type Match} from './phrases'
export {actionFor,phraseFor,setAction,indexPhrases,setPhraseForms} from './phrases'

const insertions=new WeakMap<Item,string>()
export function setInsertion(item:Item,phrase:string){insertions.set(item,phrase)}
export function insertionFor(item:Item){return insertions.get(item)}

const adjectives=new WeakMap<Item,{offset:number;words:string[]}>()
export function setAdjectives(item:Item,offset:number,phrase:string){
 adjectives.set(item,{offset,words:phrase.split(' ')})
}
export function adjectiveAt(item:Item,index:number){
 const slot=adjectives.get(item)
 return slot?.words[index-slot.offset]
}

const separable=readSeparable(splitRules)
export const separableRules=separable.rules

export function expressionAt(words:string[],index:number):Match|undefined{
 const rules=phraseMatches(words[index])
 if(!rules)return
 const adjacent=adjacentExpression(words,index)
 // In "look up at the stars", up indicates the direction of the gaze.
 if(adjacent?.entry.en==='look up'&&words[index+adjacent.parts.length]==='at')return
 // “Deactivate my account for a month” has a noun and a duration.
 // “These fees account for a third of the bill” has a verb.
 if(adjacent?.entry.en==='account for'&&['my','your','his','her','our','their','an','the','this'].includes(words[index-1]))return
 // “Went straight to the spam folder” describes routing, not walking.
 if(adjacent?.entry.en==='go straight'&&words[index-1]==='email'&&words[index+2]==='to')return
 if(adjacent)return adjacent
 for(const {entry,parts} of rules){
  const found=separable.find(entry.en,parts,words,index)
  if(!found)continue
   return {entry,parts:words.slice(index,found.end+1),separated:true,gloss:found.gloss}
 }
}
