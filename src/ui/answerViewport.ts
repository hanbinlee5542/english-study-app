// On phones the keyboard can cover part of the layout without resizing it.
// Use the visible bottom edge, including any pan applied by the browser.
export function watchAnswerViewport(field:HTMLTextAreaElement){
 const view=window.visualViewport
 const shell=field.closest<HTMLElement>('.study-shell')
 const footer=shell?.querySelector<HTMLElement>('.study-footer')
 if(!view||!shell||!footer)return
 let frame=0,align=false
 const clear=()=>{
  shell.classList.remove('keyboard-open')
  shell.style.removeProperty('--keyboard-inset')
  shell.style.removeProperty('--answer-limit')
 }
 const measure=()=>{
  frame=0
  const adjust=align
  align=false
  const editing=document.activeElement===field
  const active=shell.classList.contains('keyboard-open')
  // Pinch zoom, browser chrome and very short landscape screens should
  // keep normal document scrolling. Keep the button still during a tap.
  const freeScroll=Math.abs(view.scale-1)>.01||view.height<225
  shell.classList.toggle('free-scroll',freeScroll)
  if(freeScroll||(!editing&&!active)||innerHeight-view.height<100){
   if(active)clear()
   return
  }
  const inset=Math.max(0,innerHeight-view.height-view.offsetTop)
  shell.style.setProperty('--keyboard-inset',Math.ceil(inset)+'px')
  shell.style.setProperty('--answer-limit',Math.floor(view.height*.53)+'px')
  shell.classList.add('keyboard-open')
  if(!adjust||!editing)return
  const box=field.getBoundingClientRect()
  const bottom=view.offsetTop+view.height-footer.offsetHeight-10
  const top=view.offsetTop+8
  if(box.bottom>bottom)window.scrollBy(0,Math.ceil(box.bottom-bottom))
  else if(box.top<top)window.scrollBy(0,Math.floor(box.top-top))
 }
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)}
 const resize=()=>{align=true;schedule()}
 view.addEventListener('resize',resize)
 view.addEventListener('scroll',schedule)
 // Learners can scroll up to reread the prompt. Return to their line
 // only when they resume editing, without pulling back on every scroll.
 field.addEventListener('input',resize)
 field.addEventListener('focus',resize)
 window.addEventListener('pageshow',resize)
 resize()
 return ()=>{
  cancelAnimationFrame(frame)
  view.removeEventListener('resize',resize)
  view.removeEventListener('scroll',schedule)
  field.removeEventListener('input',resize)
  field.removeEventListener('focus',resize)
  window.removeEventListener('pageshow',resize)
  shell.classList.remove('free-scroll')
  clear()
 }
}
