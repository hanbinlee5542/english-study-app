import type {Item} from '../domain/model'

type Action={offset:number,phrase:string,sense?:string,skip:number}
const actions=new WeakMap<Item,Action>()
export function setAction(item:Item,action:Action){actions.set(item,action)}
const phrases=new Map<string,Item>()
export const actionFor=(item:Item)=>actions.get(item)
export function phraseFor(item:Item){
 const action=actions.get(item)
 return item.level>2&&action?phrases.get(action.phrase):undefined
}
export function indexPhrases(bank:Item[]){
 phrases.clear()
 for(const item of bank)if(item.level===2)phrases.set(item.en,item)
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
