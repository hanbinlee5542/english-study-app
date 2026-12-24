import type {Item,Meta} from './model'

export function collectFrom(baseItems:Item[]){
 let personal:Item[]=[]
 let collection=baseItems
 return (meta:Record<string,Meta>)=>{
   const next:Item[]=[]
   for(const m of Object.values(meta))if(m.custom&&!m.deleted)next.push(m.custom)
   if(personal.length!==next.length||next.some((item,n)=>item!==personal[n])){
    personal=next
    collection=next.length?[...baseItems,...next]:baseItems
   }
   return collection
 }
}
