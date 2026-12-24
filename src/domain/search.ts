import type {Item,Sense} from './model'

// Search only. Answer checking has its own rules for spelling and punctuation.
export function searchText(value:string){
 return value.normalize('NFKC').toLowerCase().replace(/[‘’ʼ]/g,"'").replace(/[‐‑]/g,'-').replace(/\s+/g,' ').trim()
}

export const compactGloss=(value:string)=>value.replace(/\s+/g,'').replace(/(?<!\d)[~∼](?!\d)/g,'')

type Entry=Item|Sense
type Index={main:string,all:string,korean?:string}
const index=new WeakMap<Entry,Index>()
const forms=new WeakMap<Entry,string[]>()

// The dictionary supplies its reviewed forms when the learning page opens.
// These are lookup keys only. They must not become extra accepted answers.
export function indexStudyForms(entry:Entry,variants:string[]){
 if(variants.length)forms.set(entry,variants)
 else forms.delete(entry)
 index.delete(entry)
}

const separator='\u0000'
function fields(item:Item,entry:Entry){
 let data=index.get(entry)
 if(data)return data
 const core=[entry.en??item.en,...(entry.alt??[]),entry.ko,...(entry.meanings??[])]
 const main=searchText(core.join(separator))
 const more=searchText([entry.context,entry.topic,entry.example,entry.exampleKo,...(entry.topics??[])].filter(Boolean).join(separator))
 // Delimiters prevent a query from crossing two unrelated fields.
 const variants=forms.get(entry)??[]
 data={
  main:separator+main+separator+(variants.length?searchText(variants.join(separator))+separator:''),
  all:main+separator+more,
 }
 index.set(entry,data)
 return data
}

export function exactStudyMatch(item:Item,entry:Entry,query:string){
 const data=fields(item,entry)
 if(data.main.includes(separator+query+separator))return true
 if(!/[가-힣]/.test(query))return false
 data.korean??=separator+compactGloss(searchText([entry.ko,...(entry.meanings??[])].join(separator)))+separator
 return data.korean.includes(separator+compactGloss(query)+separator)
}

export function matchesStudyText(item:Item,entry:Entry,query:string,exact=false){
 if(!query)return true
 if(!exact&&fields(item,entry).all.includes(query))return true
 return exactStudyMatch(item,entry,query)
}
