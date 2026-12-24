import type {Item} from '../domain/model'
import {remembersSense} from '../domain/senses'
import {recordedSense} from '../domain/legacySenses'
type View='player'|'cards'
export type PlayList={owner:string,view:View,ids:string[],senses?:Record<string,string>}
type CardProgress={owner:string,item:string,flip:boolean,finished:boolean,review:string[]}
const listKey={player:'playlist',cards:'cards-list'}
const progressKey={player:'last-playing',cards:'cards-progress'}

export function clearPlaylist(){
 for(const key of [...Object.values(listKey),...Object.values(progressKey)]){
  try{sessionStorage.removeItem(key)}catch{/* Account switching must still work in private windows. */}
 }
}

export function makeList(owner:string,view:View,list:Item[]):PlayList{
 const ids=list.map(i=>i.id)
 const meanings=list.filter(remembersSense).map(i=>[i.id,i.ko])
 return {owner,view,ids,...(meanings.length?{senses:Object.fromEntries(meanings)}:{})}
}

export function rememberedList(owner:string,view:View):PlayList|undefined{
 try{
  const value:PlayList=JSON.parse(sessionStorage.getItem(listKey[view])??'null')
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
  // Imports can have tied timestamps. IndexedDB can return the same cards
  // in a different order. A learner's previous shuffle should survive too.
  if(!reset&&prior&&prior.ids.length===ids.length){
   const selected=new Set(ids)
   if(selected.size===ids.length&&new Set(prior.ids).size===ids.length&&
     prior.ids.every(id=>selected.has(id)&&recordedSense(id,prior.senses?.[id])===recordedSense(id,senses?.[id])))return prior
  }
  sessionStorage.removeItem(progressKey[view])
  sessionStorage.removeItem(listKey[view])
  sessionStorage.setItem(listKey[view],JSON.stringify(list))
 }catch{/* In private windows keep the list in memory. */}
 return list
}
export function readPosition(owner:string,ids:string[]){
 try{
  const value=JSON.parse(sessionStorage.getItem(progressKey.player)??'null')
  if(!value||value.owner!==owner)return 0
  return Math.max(0,ids.indexOf(value.item))
 }catch{return 0}
}
export function rememberPosition(owner:string,item?:string){
 try{
  if(item)sessionStorage.setItem(progressKey.player,JSON.stringify({owner,item}))
  else sessionStorage.removeItem(progressKey.player)
 }catch{/* Keep the current in-memory position. */}
}

// Only IDs and the visible side belong to this tab. Resolve all text against
// the current account so a deleted card cannot be brought back by a reload.
export function readCardProgress(owner:string,ids:string[]){
 try{
  const value:CardProgress|null=JSON.parse(sessionStorage.getItem(progressKey.cards)??'null')
  if(!value||value.owner!==owner||!Array.isArray(value.review))return
  const position=ids.indexOf(value.item)
  if(position<0)return
  const visible=new Set(ids)
  const review=[...new Set(value.review.filter(id=>visible.has(id)))]
  return {position,review,flip:value.flip===true,finished:value.finished===true}
 }catch{return}
}
export function rememberCardProgress(value:CardProgress){
 try{
  sessionStorage.setItem(progressKey.cards,JSON.stringify(value))
 }catch{
  // Don't reopen a stale checkpoint when the browser refused the latest one.
  try{sessionStorage.removeItem(progressKey.cards)}catch{/* In-memory only. */}
 }
}
