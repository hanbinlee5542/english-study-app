import { useLayoutEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Bookmark, ChevronRight, X, Volume2, Pause } from 'lucide-react'
import type { Item } from '../domain/model'
import { isSavedSense } from '../domain/senses'
import { useApp } from '../app'
import { say, silence } from '../voice'
export function Dialog({title,children,close,busy=false,wide=false,pinned=false,navigation}:{title:string,children:ReactNode,close:()=>void,busy?:boolean,wide?:boolean,pinned?:boolean,navigation?:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 const heading=useId()
 useLayoutEffect(()=>{
  const d=ref.current!
  const from=document.activeElement
  d.showModal()
  return ()=>{
    d.close()
    if(from instanceof HTMLElement&&from.isConnected)from.focus({preventScroll:true})
  }
 },[])
 return <dialog ref={ref} aria-busy={busy||undefined} aria-labelledby={heading} className={(wide?'wide':'')+(pinned?' pinned':'')} onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)close()}} onClick={e=>{if(!busy&&e.target===ref.current)close()}}>
  <div className="dialog-inside">
   <header className="spread"><h2 id={heading} className={navigation?'visually-hidden':undefined}>{title}</h2>{navigation}<button type="button" className="icon" onClick={close} disabled={busy} aria-label="닫기"><X/></button></header>
   {children}
  </div>
 </dialog>
}
export function Listen({phrase,ipa,speed=1,label='발음 듣기',className='sound icon'}:{phrase:string,ipa?:string,speed?:number,label?:string,className?:string}){
 const {profile,notify}=useApp()
 const [playing,setPlaying]=useState(false)
 return <button type="button" className={className} aria-label={playing?'재생 중지':label} title={playing?'재생 중지':label} onClick={()=>{
   if(playing){silence();setPlaying(false);return}
   setPlaying(true)
   say(phrase,profile.prefs,{speed,ipa}).catch(()=>notify('이 기기에서 음성을 재생할 수 없어요.')).finally(()=>setPlaying(false))
 }}>{playing?<Pause size={19}/>:<Volume2 size={20}/>}</button>
}
export function Save({item}:{item:Item}){
 const {profile,toggleSave}=useApp()
 const meta=profile.meta[item.id]
 if(meta?.deleted)return null
 const saved=isSavedSense(item,meta)
 const label=saved?'단어장에서 빼기':meta?.saved?'이 뜻으로 저장':'단어장에 저장'
 return <button type="button" className={'icon save'+(saved?' saved':'')} title={label} aria-label={label} aria-pressed={saved} onClick={()=>toggleSave(item)}><Bookmark size={21} fill={saved?'currentColor':'none'}/></button>
}
export function LinkRow({icon,heading,note,onClick,danger=false}:{icon:ReactNode,heading:string,note?:string,onClick:()=>void,danger?:boolean}){
 return <button className={'link-row'+(danger?' danger':'')} onClick={onClick}>{icon}<span><strong>{heading}</strong>{note&&<small>{note}</small>}</span><ChevronRight size={18}/></button>
}
export function Empty({icon,title,note,children}:{icon:ReactNode,title:string,note:string,children?:ReactNode}){
 return <div className="empty"><span>{icon}</span><h3>{title}</h3><p>{note}</p>{children}</div>
}
export function Toggle({checked,onChange,label,note,disabled}:{checked:boolean,onChange:(v:boolean)=>void,label:string,note?:string,disabled?:boolean}){
 return <label className="toggle spread"><span>{label}{note&&<small>{note}</small>}</span><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/></label>
}
