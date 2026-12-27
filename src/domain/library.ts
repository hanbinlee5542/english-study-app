import type {Item,Meta,Sense} from './model'
import {inSense} from './senses'
import {manualFor} from './manualMastery'
import {automaticMastery,type Progress} from './progress'
import {searchText as lower,compactGloss as compact} from './search'

type Entry=Item|Sense
type SearchFields={en:string,ko:string,aliases:string[],short:string,alternates:string[],metadata:string,extra:string}
const terms=new WeakMap<Entry,SearchFields>()
const notes=new WeakMap<Meta,string>()
function index(i:Entry,base:Item){
 let data=terms.get(i)
 if(!data){
  const en=lower(i.en??base.en),ko=lower(i.ko)
  const aliases=[...(i.meanings??[]),...(i.alt??[])].map(lower)
  const metadata=lower([base.grammar,i.topic,i.context,i.pos,i.variants,...(i.topics??[])].filter(Boolean).join('\u0001'))
  const extra=lower([i.example,i.exampleKo,i.related,i.tip].filter(Boolean).join('\u0001'))
  data={en,ko,aliases,short:compact(ko),alternates:aliases.map(compact),metadata,extra}
  terms.set(i,data)
 }
 return data
}
function note(m:Meta){
 let text=notes.get(m)
 if(text===undefined){
  text=lower([m.memo,m.folder,...m.tags].join('\u0001'))
  notes.set(m,text)
 }
 return text
}

type SearchOptions={
 // All materials can offer another sense. A saved folder represents its bookmarks.
 allSenses?:boolean,
 forms?:Item[],
 topic?:string,
 grade?:number|null
}
const END=5
export function searchLibrary(source:Item[],meta:Record<string,Meta>,query:string,options:SearchOptions={}){
 const {direct,examples}=libraryMatches(source,meta,query,options)
 return examples.length?[...direct,...examples]:direct
}
export function libraryMatches(source:Item[],meta:Record<string,Meta>,query:string,options:SearchOptions={}){
 const needle=lower(query)
 if(!needle&&!options.topic&&options.grade==null)return {direct:source,examples:[] as Item[]}
 const spelling=query.normalize('NFKC').trim()
 const korean=/[가-힣]/.test(needle)?compact(needle):''
 const forms=new Map<string,Set<string>>()
 for(const form of options.forms??[]){
  if(lower(form.en)===needle)continue
  if(!forms.has(form.id))forms.set(form.id,new Set())
  forms.get(form.id)!.add(form.ko)
 }
 const rank:Item[][]=Array.from({length:END},()=>[])
 function eligible(entry:Entry,item:Item){
  return (!options.topic||entry.topic===options.topic||entry.topics?.includes(options.topic))&&
   (options.grade==null||entry.grade===options.grade&&!item.id.startsWith('user-'))
 }
 function score(entry:Entry,item:Item){
  if(!needle)return 0
  const {en,ko,aliases,short,alternates,metadata,extra}=index(entry,item)
  if(en===needle||ko===needle||korean&&short===korean)return 0
  if(forms.get(item.id)?.has(entry.ko)||aliases.includes(needle)||korean&&alternates.includes(korean))return 1
  if(en.startsWith(needle)||ko.startsWith(needle)||aliases.some(v=>v.startsWith(needle)))return 2
  if(en.includes(needle)||ko.includes(needle)||aliases.some(v=>v.includes(needle))||metadata.includes(needle))return 3
  if(extra.includes(needle))return 4
  return END
 }
 for(const item of source){
  let first=eligible(item,item)?item.ko:undefined
  let best=first===undefined?END:score(item,item),gloss=item.ko
  if(options.allSenses!==false&&item.senses){
   for(const sense of item.senses){
    if(sense.ko===item.ko||!eligible(sense,item))continue
    first??=sense.ko
    const n=score(sense,item)
    // Distinguish a case-sensitive spelling such as PIN from the everyday noun pin.
    if(n<best||n===0&&sense.en===spelling&&item.en!==spelling){
     best=n
     gloss=sense.ko
    }
   }
  }
  const m=meta[item.id]
  if(first!==undefined&&best>3&&m&&note(m).includes(needle)){
   best=3
   gloss=first
  }
  if(best<END)rank[best].push(inSense(item,gloss))
 }
 return {direct:rank.slice(0,4).flat(),examples:rank[4]}
}
export function matchedExcerpt(item:Item,query:string){
 const needle=lower(query)
 return [item.example,item.exampleKo,item.related,item.tip].find(field=>field&&lower(field).includes(needle))
}

/** Explain an exact secondary match without replacing the canonical headword. */
export function matchingLabel(item:Item,query:string,forms:Item[]){
 const needle=lower(query)
 if(!needle||lower(item.en)===needle||lower(item.ko)===needle)return
 const alias=item.meanings?.find(s=>lower(s)===needle)
 if(alias)return alias
 if(forms.some(f=>f.id===item.id&&f.ko===item.ko))return query.trim()
}

export type FolderCount={total:number,unseen:number,complete:number}
export const folderName=(meta:Meta)=>meta.folder.trim()||'기본'
export const masteryState=(item:Item,meta:Record<string,Meta>,progress:Progress)=>manualFor(meta[item.id],item)??automaticMastery(item,progress)
export function folderCounts(items:(Item|Pick<Item,'id'>)[],meta:Record<string,Meta>,states:Map<string,number>,history?:Progress['history']){
 const empty=():FolderCount=>({total:0,unseen:0,complete:0})
 const folders=new Map<string,FolderCount>()
 const total=empty()
 for(const item of items){
  const {id}=item
  const m=meta[id]
  if(!m?.saved||m.deleted)continue
  const name=folderName(m)
  const count=folders.get(name)??empty()
  const state='ko' in item&&history?manualFor(m,item)??automaticMastery(item,{states,history}):m.manual??states.get(id)??0
  for(const row of [count,total]){
   row.total++
   if(!state)row.unseen++
   if(state>=4)row.complete++
  }
  folders.set(name,count)
 }
 return {folders,total}
}
