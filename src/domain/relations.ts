import type {Item} from './model'
import {inSense} from './senses'

type Network={similar:Item[],opposite:Item[]}
const network=new Map<string,Network>()
const ambiguous=new Map<string,Set<string>>()
const key=(item:Item)=>item.id+'\n'+item.ko
export const relatedTo=(item:Item)=>network.get(key(item))
export const similarTerms=(item:Item)=>ambiguous.get(item.id)

export function indexRelations(items:Item[],data:string){
 network.clear()
 ambiguous.clear()
 const dictionary=new Map(items.filter(i=>i.level===1).map(i=>[i.en.toLowerCase(),i]))
 function read(unit:string){
   const [en,gloss]=unit.split(':')
   const item=dictionary.get(en)
   const sense=gloss?.replaceAll('_',' ')
   if(!item||!sense&&(item.senses?.length??0)>1)throw Error('Check word sense '+unit)
   const selected=inSense(item,sense)
   if(sense&&selected.ko!==sense)throw Error('Unknown word sense '+unit)
   return selected
 }
 function connect(a:Item,b:Item,kind:keyof Network){
   if(a.id===b.id)throw Error('Repeated relation '+a.id)
   const id=key(a)
   if(!network.has(id))network.set(id,{similar:[],opposite:[]})
   const peers=network.get(id)!
   if(peers[kind==='similar'?'opposite':'similar'].some(i=>key(i)===key(b)))throw Error('Conflicting senses '+a.en+' '+b.en)
   if(!peers[kind].some(i=>key(i)===key(b)))peers[kind].push(b)
   if(kind==='similar'){
    if(!ambiguous.has(a.id))ambiguous.set(a.id,new Set())
    ambiguous.get(a.id)!.add(b.id)
   }
 }
 for(const raw of data.split(/\r?\n/)){
   const row=raw.trim()
   if(!row||row.startsWith('#'))continue
   const sides=row.split(' / ').map(side=>side.split(/\s+/).map(read))
   if(sides.length>2||sides.flat().length<2)throw Error('Invalid pair '+row)
   for(const [n,side] of sides.entries()){
    for(const a of side){
      for(const b of side)if(a!==b)connect(a,b,'similar')
      for(const b of sides[1-n]??[])connect(a,b,'opposite')
    }
   }
 }
 return network.size
}
