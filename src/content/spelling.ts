import source from './spellings.txt?raw'

export const spellings=new Map<string,{gloss?:string,forms:string[]}>()
const sentenceVariants=new Map<string,string>()
let group='@word'
for(const line of source.split(/\r?\n/)){
 if(!line.trim()||line.startsWith('#'))continue
 if(line.startsWith('@')){group=line;continue}
 const [name,...forms]=line.split('|')
 const [key,gloss]=name.split(':')
 if(group!=='@inflected')spellings.set(key,{gloss,forms})
 if(group==='@word')continue
 if(gloss||!forms.length||[key,...forms].some(word=>!word||/\s/.test(word)))throw Error('Invalid sentence spelling '+name)
 for(const variant of forms)sentenceVariants.set(variant.toLowerCase(),key)
}

// Input has already been lowercased. Keep boundaries, punctuation and accents
// unless there is a reviewed equivalent for this exact word and inflection.
export function standardSpelling(text:string){
 return text.replace(/[\p{L}\p{M}\p{N}_-]+/gu,word=>sentenceVariants.get(word)??word)
}
