import {useLayoutEffect,useRef} from 'react'

// Navigation and actions wrap independently at larger system font sizes.
// Reserve their actual heights, including the device's bottom safe area.
export function useBarHeight<T extends HTMLElement>(property:'--rail-height'|'--actions-height'){
 const ref=useRef<T>(null)
 useLayoutEffect(()=>{
  const bar=ref.current
  const shell=bar?.closest<HTMLElement>('.shell')
  if(!bar||!shell)return
  const measure=()=>shell.style.setProperty(property,Math.ceil(bar.getBoundingClientRect().height)+'px')
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure)
  measure()
  observer?.observe(bar,{box:'border-box'})
  if(!observer)window.addEventListener('resize',measure)
  return ()=>{
   observer?.disconnect()
   window.removeEventListener('resize',measure)
   shell.style.removeProperty(property)
  }
 },[property])
 return ref
}
