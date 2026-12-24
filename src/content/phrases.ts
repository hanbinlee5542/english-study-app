import type {Item} from '../domain/model'
import {indexStudyForms} from '../domain/search'

type Action={offset:number,phrase:string,sense?:string,skip:number}
const actions=new WeakMap<Item,Action>()
export function setAction(item:Item,action:Action){actions.set(item,action)}
const phrases=new Map<string,Item>()
const phraseForms=new WeakMap<Item,string[]>()
export function setPhraseForms(item:Item,forms:string[]){
 phraseForms.set(item,forms)
 for(const entry of item.senses??[item])indexStudyForms(entry,forms)
}
export type Match={entry:Item,parts:string[],separated?:boolean,gloss?:string}
const expressionIndex=new Map<string,Match[]>()
export const phraseMatches=(word:string)=>expressionIndex.get(word)
export function adjacentExpression(words:string[],index:number){
 return phraseMatches(words[index])?.find(rule=>rule.parts.every((word,n)=>word===words[index+n]))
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
