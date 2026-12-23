import {createContext, useCallback, useContext, useEffect, useMemo, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {baseItems,withUserItems} from './content/bank'
import {type Profile,type Prefs,type Item,type Meta, type Task,type Session,emptyMeta,uid} from './domain/model'
import {creditTime,StudyClock,type TimeTarget} from './domain/activity'
import {buildProgress} from './domain/progress'
import {begin,setSession} from './domain/session'
import {question,testQuestion,type StudyPlan} from './domain/plan'
import {silence} from './voice'
import {rememberList} from './storage/player'
import {saveProfile} from './storage/db'
import {localAccount,useSync,type Account} from './storage/cloud'

export const routes=['home','learn','review','words','stats','settings','study','result','cards','player'] as const
export type Route=typeof routes[number]
function getRoute(){
 const [path,id='']=location.hash.slice(1).split('/')
 return {page:routes.find(r=>r===path)??'home',id}
}
export function go(page:Route,id=''){
 const hash='#'+page+(id?'/'+id:'')
 if(location.hash!==hash)location.hash=hash
 window.scrollTo(0,0)
}
export type Overlay={type:'detail',item:Item}|{type:'install'|'goal'|'account'|'diagnosis'}|null
type Update=(p:Profile)=>Profile
function useController(initial:Profile,account:Account,temporary:boolean){
 const [route,setRoute]=useState(getRoute)
 const [profile,setProfile]=useState(initial)
 const latest=useRef(initial)
 const [message,setMessage]=useState('')
 const [saveError,setSaveError]=useState(false)
 const [overlay,setOverlay]=useState<Overlay>(null)
 const [time,setTime]=useState(Date.now)
 const [playlist,setPlaylist]=useState<string[]>([])
 const [online,setOnline]=useState(navigator.onLine)
 const revision=useRef(0)
 const notify=useCallback((v:string)=>setMessage(v),[])
 const store=useCallback((p:Profile)=>{
  if(temporary)return
  const version=++revision.current
  void saveProfile(account.id,p).then(()=>{
    if(version===revision.current)setSaveError(false)
  }).catch(()=>setSaveError(true))
 },[account.id,temporary])
 const update=useCallback((fn:Update)=>{
   const p=fn(latest.current)
   if(p===latest.current)return
   latest.current=p
   setProfile(p)
   store(p)
 },[store])
 const cloud=useSync(account,latest,profile,update,online)
 const changePrefs=(patch:Partial<Prefs>)=>update(p=>({...p,prefs:{...p.prefs,...patch,updated:Date.now()}}))
 const changeMeta=(id:string,patch:Partial<Meta>)=>update(p=>({...p,meta:{...p.meta,[id]:{...(p.meta[id]??emptyMeta()),...patch,updated:Date.now()}}}))
 const toggleSave=(i:Item)=>{
   const saved=!profile.meta[i.id]?.saved
   changeMeta(i.id,{saved})
   notify(saved?'단어장에 저장했어요.':'단어장에서 뺐어요.')
 }
 const bank=useMemo(()=>withUserItems(profile.meta),[profile.meta])
 const items=useMemo(()=>new Map(bank.map(i=>[i.id,i])),[bank])
 const progress=useMemo(()=>buildProgress(profile.attempts),[profile.attempts])
 const active=useMemo(()=>Object.values(profile.sessions).filter(s=>!s.finished).sort((a,b)=>b.updated-a.updated),[profile.sessions])
 const launch=(s:Session)=>{
  update(p=>setSession(p,s))
  setOverlay(null)
  go('study',s.id)
 }
 function start(title:string,rows:StudyPlan['rows'],endless?:{pool:Item[],types:Task[]}){
  try{
   const queue=rows.map(({item,type})=>question(item,type,bank))
   const s=begin(title,queue,endless?'endless':'normal',endless?.pool.map(i=>i.id),endless?.types)
   if(endless)s.poolSenses=Object.fromEntries(endless.pool.filter(i=>i.senses&&items.get(i.id)?.ko!==i.ko).map(i=>[i.id,i.ko]))
   launch(s)
  }catch(e){notify((e as Error).message)}
 }
 const diagnose=()=>launch(begin('어휘 실력 진단',[testQuestion(baseItems,1,[])],'test'))
 const openList=(list:Item[],view:'cards'|'player')=>{
  const ids=list.map(i=>i.id)
  setPlaylist(ids)
  rememberList(account.id,view,ids)
  setOverlay(null)
  go(view)
 }
 const timerKey=useRef(uid())
 const tick=useCallback((days:Record<string,number>,target?:TimeTarget)=>{
  update(p=>creditTime(p,timerKey.current,days,target))
 },[update])
 useEffect(()=>{
  const onRoute=()=>{
   setRoute(getRoute())
   setOverlay(null)
   window.scrollTo(0,0)
   silence()
  }
  const check=()=>setOnline(navigator.onLine)
  const clock=window.setInterval(()=>setTime(Date.now()),15000)
  window.addEventListener('hashchange',onRoute)
  window.addEventListener('online',check)
  window.addEventListener('offline',check)
  return ()=>{
   window.removeEventListener('hashchange',onRoute)
   window.removeEventListener('online',check)
   window.removeEventListener('offline',check)
   clearInterval(clock)
  }
 },[])
 useEffect(()=>{
   const mq=window.matchMedia('(prefers-color-scheme: dark)')
   const sync=()=>{
     const mode=profile.prefs.theme
     const dark=mode==='dark'||(mode==='system'&&mq.matches)
     document.documentElement.dataset.theme=dark?'dark':'light'
     document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#161620':'#f8f9fc')
   }
   sync()
   mq.addEventListener('change',sync)
   return ()=>mq.removeEventListener('change',sync)
 },[profile.prefs.theme])
 useEffect(()=>{
   if(message){
    const id=setTimeout(()=>setMessage(''),2800)
    return ()=>clearTimeout(id)
   }
 },[message])
 return {route,profile,update,changePrefs,changeMeta,toggleSave,items,bank,progress,active,start,diagnose,go,
  notify,overlay,setOverlay,time,online,openList,playlist,tick,message,saveError,cloud,temporary}
}
type Controller=ReturnType<typeof useController>
const Context=createContext<Controller|null>(null)
export function Provider({initial,children,user=localAccount,temporary=false}:{initial:Profile,children:ReactNode,user?:Account,temporary?:boolean}){
 const value=useController(initial,user,temporary)
 return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useApp(){
 const ctx=useContext(Context)
 if(!ctx)throw Error('Missing provider')
 return ctx
}
export function useStudyTimer(enabled:boolean,session?:string,question?:string){
 const {tick}=useApp()
 const current=useRef<StudyClock|null>(null)
 useLayoutEffect(()=>{
  if(!enabled)return
  const target=session&&question?{session,question}:undefined
  const clock=new StudyClock(performance.now(),!document.hidden,days=>tick(days,target))
  current.current=clock
  const pulse=()=>clock.advance(performance.now())
  const signal=()=>clock.interact(performance.now())
  const suspend=()=>clock.setRunning(false,performance.now())
  const resume=()=>clock.setRunning(!document.hidden,performance.now())
  const interval=window.setInterval(pulse,1000)
  const events=['pointerdown','keydown','touchstart','scroll','input']
  for(const event of events)window.addEventListener(event,signal,{passive:true})
  window.addEventListener('blur',suspend)
  window.addEventListener('focus',resume)
  window.addEventListener('pagehide',suspend)
  window.addEventListener('pageshow',resume)
  document.addEventListener('visibilitychange',resume)
  return ()=>{
    clearInterval(interval)
    current.current=null
    for(const event of events)window.removeEventListener(event,signal)
    window.removeEventListener('blur',suspend)
    window.removeEventListener('focus',resume)
    window.removeEventListener('pagehide',suspend)
    window.removeEventListener('pageshow',resume)
    document.removeEventListener('visibilitychange',resume)
    suspend()
  }
 },[tick,session,question,enabled])
 return useCallback(()=>{
    const clock=current.current
    clock?.advance(performance.now())
    clock?.flush()
 },[])
}
