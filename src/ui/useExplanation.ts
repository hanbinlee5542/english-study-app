import {useLayoutEffect,useRef,useState} from 'react'

// Only the attempt's opaque id and scroll offsets belong in history. Do not
// expose a sentence, answer or private vocabulary there or in the address.
type Position={attempt:string,top:number,page:number}
function entry(attempt?:string):Position|undefined{
 const value=history.state?.daylingRead
 if(attempt&&value?.attempt===attempt&&Number.isFinite(value.top)&&Number.isFinite(value.page))return value
}
function remember(place:Position){
 try{history.pushState({daylingRead:place},'')}catch{
  // The on-screen close control also works in a restricted browser.
 }
}

export function useExplanation(attempt?:string){
 const button=useRef<HTMLButtonElement>(null)
 const origin=useRef(entry(attempt))
 const [open,setOpen]=useState(()=>!attempt||!!origin.current)

 function toggle(){
  const area=button.current?.closest<HTMLElement>('.feedback')
  if(!area||!attempt)return
  if(open){
   if(entry(attempt))history.back()
   else setOpen(false)
   return
  }
  origin.current={attempt,top:area.scrollTop,page:window.scrollY}
  remember(origin.current)
  setOpen(true)
 }

 useLayoutEffect(()=>{
  if(!attempt)return
  const url=location.href
  function back(){
   if(location.href!==url)return
   const place=entry(attempt)
   if(place){
    origin.current=place
    setOpen(true)
    return
   }
   if(!origin.current)return
   // A nested word or grammar sheet gets the first Back action.
   const modal=Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1)
   if(modal){
    remember(origin.current)
    modal.dispatchEvent(new Event('cancel',{cancelable:true}))
    return
   }
   setOpen(false)
  }
  function escape(e:KeyboardEvent){
   if(e.key!=='Escape'||!origin.current||e.isComposing||e.repeat||document.querySelector('dialog[open]'))return
   e.preventDefault()
   e.stopPropagation()
   if(entry(attempt))history.back()
   else setOpen(false)
  }
  window.addEventListener('popstate',back)
  window.addEventListener('keydown',escape,true)
  return ()=>{
   window.removeEventListener('popstate',back)
   window.removeEventListener('keydown',escape,true)
   // Advancing to the next question should not leave a spurious Back
   // step. Real navigation (e.g. to a folder) must keep its return point.
   if(location.href===url&&entry(attempt))history.back()
  }
 },[attempt])

 useLayoutEffect(()=>{
  const control=button.current
  const area=control?.closest<HTMLElement>('.feedback')
  if(!area||!control||!origin.current)return
  control.focus({preventScroll:true})
  if(open){
   const top=control.parentElement!.getBoundingClientRect().top
   if(area.scrollHeight>area.clientHeight){
    area.scrollTop+=top-area.getBoundingClientRect().top-6
   }else if(area.getBoundingClientRect().bottom>innerHeight){
    window.scrollBy(0,top-10)
   }
  }else{
   area.scrollTop=origin.current.top
   window.scrollTo(0,origin.current.page)
   origin.current=undefined
  }
 },[open])
 return {button,open,toggle}
}
