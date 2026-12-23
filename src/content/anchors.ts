import type {Item} from '../domain/model'
import splitRules from './separable.txt?raw'

type Action={offset:number,phrase:string,sense?:string,skip:number}
const actions=new WeakMap<Item,Action>()
export function setAction(item:Item,action:Action){actions.set(item,action)}
const phrases=new Map<string,Item>()
const phraseForms=new WeakMap<Item,string[]>()
export function setPhraseForms(item:Item,forms:string[]){phraseForms.set(item,forms)}
type Match={entry:Item,parts:string[],separated?:boolean,gloss?:string}
const expressionIndex=new Map<string,Match[]>()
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
 const rules=expressionIndex.get(words[index])
 if(!rules)return
 const adjacent=rules.find(rule=>rule.parts.every((word,n)=>word===words[index+n]))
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
export const actionFor=(item:Item)=>actions.get(item)
export function phraseFor(item:Item){
 const action=actions.get(item)
 return item.level>2&&action?phrases.get(action.phrase):undefined
}
export function indexPhrases(bank:Item[]){
 phrases.clear()
 expressionIndex.clear()
 for(const item of bank){
   if(item.level!==2)continue
   phrases.set(item.en,item)
   if(item.pattern)continue
   for(const spelling of [item.en,...(phraseForms.get(item)??[])]){
    const parts=spelling.toLowerCase().replaceAll('’',"'").split(' ')
    if(!expressionIndex.has(parts[0]))expressionIndex.set(parts[0],[])
    expressionIndex.get(parts[0])!.push({entry:item,parts})
   }
 }
 for(const matches of expressionIndex.values())matches.sort((a,b)=>b.parts.length-a.parts.length)
 // Pair a short expression with a complete sentence from the same situation.
 const examples=new Map<Item,Item>()
 for(const sentence of bank){
   const phrase=phraseFor(sentence)
   if(!phrase||phrase.example||sentence.level>5)continue
   const previous=examples.get(phrase)
   if(!previous||sentence.level<previous.level||sentence.level===previous.level&&sentence.en.length<previous.en.length)examples.set(phrase,sentence)
 }
 for(const [phrase,sentence] of examples){
   phrase.example=sentence.en
   phrase.exampleKo=sentence.ko
 }
}
