import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react'
import {baseItems,withUserItems} from './content/bank'
import {type Profile,type Prefs,type Item,type Meta, type Task,type Session,emptyMeta,dateKey,uid} from './domain/model'
import {buildProgress} from './domain/progress'
import {begin,setSession} from './domain/session'
import {question,testQuestion,type StudyPlan} from './domain/plan'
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
  try{sessionStorage.setItem('playlist',JSON.stringify(ids))}catch{ /* memory fallback */ }
  setOverlay(null)
  go(view)
 }
 const timerKey=useRef(uid())
 const tick=useCallback((id:string,seconds:number)=>{
  if(seconds<=0)return
  const key=dateKey()+'-'+timerKey.current
  update(p=>{
    const s=p.sessions[id]
    const sessions=!s||s.finished||s.submitted?p.sessions:{...p.sessions,[id]:{...s,activeSeconds:s.activeSeconds+seconds}}
    return {...p,sessions,seconds:{...p.seconds,[key]:(p.seconds[key]??0)+seconds}}
  })
 },[update])
 useEffect(()=>{
  const onRoute=()=>{
   setRoute(getRoute())
   setOverlay(null)
   window.scrollTo(0,0)
   window.speechSynthesis?.cancel()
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
export function useStudyTimer(id:string,enabled:boolean){
 const {tick}=useApp()
 useEffect(()=>{
  if(!enabled)return
  let last=performance.now(),active=last,pending=0
  function flush(){
   if(pending>=.1){tick(id,Math.round(pending*10)/10);pending=0}
  }
  function count(){
    const now=performance.now()
    if(!document.hidden&&now-active<60000&&now-last<4000) pending+=(now-last)/1000
    last=now
    if(pending>=5)flush()
  }
  const signal=()=>{count();active=performance.now()}
  const onHide=()=>{if(document.hidden)flush();else signal()}
  const interval=window.setInterval(count,1000)
  for(const event of ['pointerdown','keydown','touchstart','scroll'])window.addEventListener(event,signal,{passive:true})
  document.addEventListener('visibilitychange',onHide)
  window.addEventListener('pagehide',flush)
  return ()=>{
    clearInterval(interval)
    count();flush()
    for(const event of ['pointerdown','keydown','touchstart','scroll'])window.removeEventListener(event,signal)
    document.removeEventListener('visibilitychange',onHide)
    window.removeEventListener('pagehide',flush)
  }
 },[tick,id,enabled])
}
