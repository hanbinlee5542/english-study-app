import {type Item,type Meta} from './model'
const lower=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim()
const termCache=new WeakMap<Item,{en:string,ko:string,full:string}>()
const noteCache=new WeakMap<Meta,string>()
function index(i:Item){
 let data=termCache.get(i)
 if(!data){
   const en=lower(i.en),ko=lower(i.ko)
   const all=[i.grammar,i.topic,i.context,i.example,i.exampleKo,i.pos,i.variants,...(i.alt??[]),...(i.topics??[]),...(i.meanings??[]),
    ...(i.senses??[]).flatMap(s=>[s.ko,...s.meanings,...s.topics,s.example,s.exampleKo,s.context,s.variants])].filter(Boolean)
   data={en,ko,full:lower(all.join('\u0001'))}
   termCache.set(i,data)
 }
 return data
}
function note(m:Meta){
 let text=noteCache.get(m)
 if(text===undefined){
  text=lower([m.memo,m.folder,...m.tags].join('\u0001'))
  noteCache.set(m,text)
 }
 return text
}

export function searchLibrary(source:Item[],meta:Record<string,Meta>,query:string){
 const needle=lower(query)
 if(!needle)return source
 const rank:Item[][]=[[],[],[],[]]
 for(const item of source){
   const {en,ko,full}=index(item)
   const m=meta[item.id]
   if(en===needle||ko===needle)rank[0].push(item)
   else if(en.startsWith(needle)||ko.startsWith(needle))rank[1].push(item)
   else if(en.includes(needle)||ko.includes(needle)||m&&note(m).includes(needle))rank[2].push(item)
   else if(full.includes(needle))rank[3].push(item)
 }
 return rank.flat()
}
