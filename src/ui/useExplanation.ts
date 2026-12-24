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

function topDialog(){
 return Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1)
}
function dismiss(dialog:HTMLDialogElement){
 dialog.dispatchEvent(new Event('cancel',{cancelable:true}))
}

// The guard belongs to the active set, not the current question. Reuse the
// same entry when progressing, returning from another tab or refreshing.
export function useStudyBack(onExit:()=>void){
 useLayoutEffect(()=>{
  const url=location.href
  function enter(){
   if(history.state?.daylingStudy||history.state?.daylingRead)return false
   try{history.pushState({daylingStudy:true},'')}catch{return false}
   return true
  }
  function back(){
   if(location.href!==url||!enter())return
   const dialog=topDialog()
   if(dialog)dismiss(dialog)
   else onExit()
  }
  enter()
  window.addEventListener('popstate',back)
  return ()=>window.removeEventListener('popstate',back)
 },[onExit])
}

// Called by the visible close control as well as keyboard navigation.
export function returnToFeedback(){
 const panel=document.querySelector<HTMLButtonElement>('.feedback .explanation>.expand[aria-expanded=true]')
 if(!panel)return false
 panel.click()
 return true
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
   const modal=topDialog()
   if(modal){
    remember(origin.current)
    dismiss(modal)
    return
   }
   setOpen(false)
  }
  window.addEventListener('popstate',back)
  return ()=>{
   window.removeEventListener('popstate',back)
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
