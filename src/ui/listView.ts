import {useLayoutEffect,useState} from 'react'
import {useApp} from '../app'

// In-memory navigation only. Queries and personal filter choices must not
// go into the URL, persisted browser history, backups or a sync payload.
export function useListField<T>(name:string,initial:T){
 const {view,route}=useApp()
 const key=route.page+'/'+name
 const [value,setValue]=useState<T>(()=>{
  // A link from a specific bookmark opens that folder, even if the user
  // was last browsing a different one, or the grammar tab.
  if(explicitView(route.page,route.id))return initial
  return view.fields.has(key)?view.fields.get(key) as T:initial
 })
 useLayoutEffect(()=>{
  view.fields.set(key,value)
 },[view,key,value])
 return [value,setValue] as const
}

const explicitView=(page:string,id:string)=>page==='words'&&id==='folder'||page==='learn'&&id==='settings'

export type ReadingPoint={y:number,row?:string,top?:number}
function rows(){
 return document.querySelectorAll<HTMLElement>('main [data-list-row]')
}
function point():ReadingPoint{
 const y=window.scrollY
 if(y>0){
  const items=rows()
  // Word and review rows are vertically ordered. Find the first visible
  // row without reading layout for every entry of a long list.
  let start=0,end=items.length
  if(items[0]?.closest('.items,.grammar-list')){
   while(start<end){
    const mid=(start+end)>>>1
    if(items[mid].getBoundingClientRect().bottom<=0)start=mid+1
    else end=mid
   }
  }
  for(let i=start;i<items.length;i++){
   const row=items[i],box=row.getBoundingClientRect()
   if(box.bottom>0&&box.top<innerHeight)return {y,row:row.dataset.listRow,top:box.top}
  }
 }
 return {y}
}

export function useListScroll(section=''){
 const {view,route}=useApp()
 const page=route.page,id=route.id
 useLayoutEffect(()=>{
  const key=page+'/'+section
  const hash=location.hash
  const position=view.positions.get(key)
  if(page==='review')view.review=section
  const fresh=explicitView(page,id)
  if(position&&!fresh){
   let y=position.y
   if(position.row&&position.top!==undefined){
    const row=Array.from(rows()).find(el=>el.dataset.listRow===position.row)
    if(row)y=window.scrollY+row.getBoundingClientRect().top-position.top
   }
   window.scrollTo(0,y)
  }
  function record(){
   // Navigation returns the viewport to the top before this page unmounts.
   // Ignore that scroll when the hash already belongs to the new page.
   if(location.hash===hash)view.positions.set(key,point())
  }
  record()
  window.addEventListener('scroll',record,{passive:true})
  return ()=>window.removeEventListener('scroll',record)
 },[view,page,id,section])
}
