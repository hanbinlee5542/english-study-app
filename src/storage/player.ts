type View='player'|'cards'
export type PlayList={owner:string,view:View,ids:string[]}

export function rememberedList(owner:string,view:View):string[]{
 try{
  const value:PlayList=JSON.parse(sessionStorage.getItem('playlist')??'null')
  if(!value||value.owner!==owner||value.view!==view||!Array.isArray(value.ids)||!value.ids.every(s=>typeof s==='string'))return []
  return value.ids
 }catch{return []}
}
export function rememberList(owner:string,view:View,ids:string[],reset=false){
 try{
  const previous=rememberedList(owner,view)
  if(reset||previous.length!==ids.length||ids.some((id,i)=>previous[i]!==id))sessionStorage.removeItem('last-playing')
  sessionStorage.setItem('playlist',JSON.stringify({owner,view,ids}))
 }catch{/* Private windows may only be able to retain the in-memory list. */}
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
