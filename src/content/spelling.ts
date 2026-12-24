import {wordSpellings,sentenceSpellings,inflectedSpellings} from './spelling-data'

export const spellings=new Map<string,{gloss?:string,forms:string[]}>()
const sentenceVariants=new Map<string,string>()
for(const [name,...forms] of [...wordSpellings,...sentenceSpellings]){
 const [key,gloss]=name.split(':')
 spellings.set(key,{gloss,forms})
}
for(const [key,...forms] of [...sentenceSpellings,...inflectedSpellings]){
 if([key,...forms].some(word=>!word||/[:\s]/.test(word)))throw Error('Invalid sentence spelling '+key)
 for(const variant of forms)sentenceVariants.set(variant.toLowerCase(),key)
}

// Input has already been lowercased. Keep boundaries, punctuation and accents
// unless there is a reviewed equivalent for this exact word and inflection.
export function standardSpelling(text:string){
 // The market name has three established apostrophe spellings.
 // Other possessives keep their punctuation.
 const market=text.replace(/\bfarmer(?:s'|'s)(?= markets?\b)/g,'farmers')
 return market.replace(/[\p{L}\p{M}\p{N}_-]+/gu,word=>sentenceVariants.get(word)??word)
}
