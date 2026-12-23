import type {Config, Item, Sense} from './model'

/** Keep one headword ID. A question retains the gloss in use when it was created. */
export function inSense(item:Item,gloss?:string):Item{
 if(!gloss||gloss===item.ko)return item
 const sense=item.senses?.find(s=>s.ko===gloss)
 return sense?{...item,related:undefined,tip:undefined,variants:undefined,...sense}:item
}

export function allMeanings(item:Item){
 return item.senses?.flatMap(s=>[s.ko,...s.meanings])??[item.ko,...(item.meanings??[])]
}

export function forTopic(item:Item,config:Pick<Config,'topic'|'grade'>,query:string):Item|undefined{
 const matches=(s:Item|Sense)=>(!config.topic||s.topic===config.topic||s.topics?.includes(config.topic))&&
   (config.grade===null||s.grade===config.grade)&&
   (!query||[item.en,s.ko,s.context,s.topic,s.example,s.exampleKo,...(s.meanings??[]),...(s.topics??[])].some(t=>t?.toLowerCase().includes(query)))
 if(matches(item))return item
 const match=item.senses?.find(matches)
 if(match)return inSense(item,match.ko)
}
