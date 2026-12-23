import type {Item} from '../domain/model'
type View='player'|'cards'
export type PlayList={owner:string,view:View,ids:string[],senses?:Record<string,string>}

export function makeList(owner:string,view:View,list:Item[]):PlayList{
 const ids=list.map(i=>i.id)
 const meanings=list.filter(i=>i.senses?.length).map(i=>[i.id,i.ko])
 return {owner,view,ids,...(meanings.length?{senses:Object.fromEntries(meanings)}:{})}
}

export function rememberedList(owner:string,view:View):PlayList|undefined{
 try{
  const value:PlayList=JSON.parse(sessionStorage.getItem('playlist')??'null')
  if(!value||value.owner!==owner||value.view!==view||!Array.isArray(value.ids)||!value.ids.every(s=>typeof s==='string'))return
  if(value.senses&&(
   typeof value.senses!=='object'||Array.isArray(value.senses)||
   !Object.values(value.senses).every(s=>typeof s==='string')
  ))return
  return value
 }catch{return}
}
export function rememberList(list:PlayList,reset=false){
 try{
  const {owner,view,ids,senses}=list
  const prior=rememberedList(owner,view)
  if(reset||!prior||prior.ids.length!==ids.length||
   ids.some((id,i)=>prior.ids[i]!==id||prior.senses?.[id]!==senses?.[id])){
   sessionStorage.removeItem('last-playing')
  }
  sessionStorage.removeItem('playlist')
  sessionStorage.setItem('playlist',JSON.stringify(list))
 }catch{/* In private windows keep the list in memory. */}
}
export function readPosition(owner:string,ids:string[]){
 try{
  const value=JSON.parse(sessionStorage.getItem('last-playing')??'null')
  if(!value||value.owner!==owner)return 0
  return Math.max(0,ids.indexOf(value.item))
 }catch{return 0}
}
export function rememberPosition(owner:string,item?:string){
 try{
  if(item)sessionStorage.setItem('last-playing',JSON.stringify({owner,item}))
  else sessionStorage.removeItem('last-playing')
 }catch{/* Keep the current in-memory position. */}
}
