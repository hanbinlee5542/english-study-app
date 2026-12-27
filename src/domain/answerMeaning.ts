import {formCandidates} from '../content/forms'
import {formsForPhrase} from '../content/phrases'
import {dictionaryTerm,type DictionaryReply} from '../beta/dictionary'
import type {AccessRuntime} from '../beta/runtime'
import type {Attempt,Item} from './model'
import {normalize} from './normalize'
import {spellingPrompt} from './p02'
import {inSense} from './senses'
import {canStudy} from './validation'

type Match={base:string,meanings:string[]}
const indexes=new WeakMap<Item[],{size:number,phrases:Map<string,Item[]>}>()
function phrasesFor(bank:Item[]){
 const cached=indexes.get(bank)
 if(cached?.size===bank.length)return cached.phrases
 const phrases=new Map<string,Item[]>()
 for(const item of bank){
  if(item.level!==2&&!(item.level===1&&item.id.startsWith('user-')))continue
  for(const sense of item.senses??[item]){
   const entry=inSense(item,sense.ko)
   for(const term of [entry.en,...(entry.alt??[]),...(formsForPhrase(item)??[])]){
    const key=normalize(term)
    const group=phrases.get(key)??[]
    group.push(entry)
    phrases.set(key,group)
   }
  }
 }
 indexes.set(bank,{size:bank.length,phrases})
 return phrases
}

export function wrongSpelling(a:Pick<Attempt,'type'|'result'|'answer'|'assessment'>){
 return a.type==='spelling'&&a.result==='wrong'&&!a.assessment&&!!a.answer.trim()
}

// Keep the entire phrase intact. The study form index includes competing
// lemmas such as "saw", which could also be the past tense of "see".
export function localMeanings(bank:Item[],answer:string):Match[]{
 const key=normalize(answer)
 if(!key)return []
 const byLemma=new Map<string,Set<string>>()
 for(const item of [...formCandidates(key),...(phrasesFor(bank).get(key)??[])]){
  if(!canStudy(item))continue
  const base=normalize(item.en)===key?'':item.en
  const meanings=byLemma.get(base)??new Set<string>()
  meanings.add(spellingPrompt(item))
  byLemma.set(base,meanings)
 }
 return Array.from(byLemma,([base,meanings])=>({base,meanings:[...meanings]}))
}

export async function externalMeaning(answer:string,enabled:boolean,access:AccessRuntime|undefined,signal:AbortSignal):Promise<DictionaryReply>{
 const text=answer.trim().replace(/[‘’]/g,"'").replace(/ +/g,' ')
 if(!dictionaryTerm(text))return {kind:'restricted'}
 if(!navigator.onLine||access&&!access.status().connected)return {kind:'offline'}
 if(!enabled||!access?.status().dictionary||!access.lookup)return {kind:'unavailable'}
 try{return await access.lookup(text,signal)}
 catch{return {kind:navigator.onLine?'error':'offline'}}
}
