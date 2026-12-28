import {createContext, useCallback, useContext, useEffect, useMemo, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {markBridge,assignScope} from './domain/courseRecords'
import {betaBuild} from './beta/edition'
import {runtime} from './beta/runtime'
import {releaseView} from './beta/visibility'
import type {Usage} from './content/reading'
import type {ReadingPoint} from './ui/listView'
import {baseItems,createLibrary} from './content/bank'
import {type Prefs,type Item,type Meta,type Config,type Session,uid} from './domain/model'
import {creditTime,StudyClock,type TimeTarget} from './domain/activity'
import {buildProgress} from './domain/progress'
import {promotionFor} from './domain/promotion'
import {bookmark,isSavedSense} from './domain/senses'
import {begin,setSession} from './domain/start'
import {reconcileLessons} from './domain/lessonQueue'
import {manuallyCompleted} from './domain/manualMastery'
import {canStudy,materialState} from './domain/validation'
import {practiceQuestion,question,testQuestion,type StudyPlan} from './domain/plan'
import {silence} from './voice'
import {clearPlaylist,makeList,rememberList,type PlayList} from './storage/player'
import type {LocalSnapshot} from './storage/db'
import {editMeta} from './storage/merge'
import {useLocalProfile} from './storage/replica'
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
export type Overlay={type:'detail'|'move',item:Item,usage?:Usage}|{type:'install'|'goal'|'account'|'diagnosis'}|null
function useController(initial:LocalSnapshot,account:Account,temporary:boolean){
 const [route,setRoute]=useState(getRoute)
 const [message,setMessage]=useState('')
 const [overlay,setOverlay]=useState<Overlay>(null)
 const [time,setTime]=useState(Date.now)
 const [playlist,setPlaylist]=useState<PlayList>()
 const [online,setOnline]=useState(navigator.onLine)
 const notify=useCallback((v:string)=>setMessage(v),[])
 const epoch=useRef(0)
 const onReplace=useCallback((external:boolean)=>{
  epoch.current++
  silence()
  setOverlay(null)
  setPlaylist(undefined)
  clearPlaylist()
  if(!external)return
  go('home')
  notify('다른 창에서 기록을 초기화하거나 복원해 새로 불러왔어요.')
 },[notify])
 const {profile:storedProfile,latest,update,flush,replace,importRecords,retrySave,saveError}=useLocalProfile(account.id,initial,temporary,onReplace)
 const cloud=useSync(account,latest,storedProfile,update,online,flush,importRecords)
 const collect=useMemo(createLibrary,[])
 const bank=useMemo(()=>collect(storedProfile.meta),[collect,storedProfile.meta])
 const items=useMemo(()=>new Map(bank.map(i=>[i.id,i])),[bank])
 const visible=useMemo(()=>betaBuild?releaseView(storedProfile,items):storedProfile,[storedProfile,items])
 // Reconcile before mounting a prompt (including its sound and microphone).
 // Apply the same queue to storage, retaining any records outside this edition.
 const profile=useMemo(()=>reconcileLessons(visible,bank,items),[visible,bank,items])
 useLayoutEffect(()=>{
  if(profile===visible)return
  update(p=>p!==storedProfile?p:{...p,sessions:{...p.sessions,...profile.sessions}})
 },[profile,visible,storedProfile,update])
 useLayoutEffect(()=>{
  if(!betaBuild)return
  const access=runtime()
  access.flush=flush
  window.addEventListener('dayling-pause',silence)
  return ()=>{access.flush=undefined;window.removeEventListener('dayling-pause',silence)}
 },[flush])
 const changePrefs=(patch:Partial<Prefs>)=>update(p=>({...p,prefs:{...p.prefs,...patch,updated:Date.now()}}))
 const changeMeta=(id:string,patch:Partial<Meta>,editing?:Meta)=>update(p=>{
  const changed=editMeta(p,id,patch,editing)
  if(!('manual' in patch||'manualBySense' in patch))return changed
  const current=betaBuild?releaseView(changed,items):changed
  const cleaned=reconcileLessons(current,bank,items)
  return cleaned===current?changed:{...changed,sessions:{...changed.sessions,...cleaned.sessions}}
 })
 const notifyStored=(message:string)=>{
   if(temporary){notify('이 창에서만 유지돼요. 나가기 전에 기록을 백업하세요.');return}
   void flush().then(()=>notify(message)).catch(()=>{})
 }
 const toggleSave=(i:Item)=>{
   const meta=profile.meta[i.id]
   const remove=isSavedSense(i,meta)
   changeMeta(i.id,remove?{saved:false}:bookmark(i))
   notifyStored(remove?'단어장에서 뺐어요.':meta?.saved?'단어장에 표시할 뜻을 바꿨어요.':'단어장에 저장했어요.')
 }

 const progress=useMemo(()=>buildProgress(profile.attempts,profile.prefs.decisions),[profile.attempts,profile.prefs.decisions])
 const active=useMemo(()=>Object.values(profile.sessions).filter(s=>!s.finished).sort((a,b)=>b.updated-a.updated),[profile.sessions])
 const launch=(s:Session)=>{
  update(p=>setSession(p,s))
  setOverlay(null)
  go('study',s.id)
 }
 function start(title:string,rows:StudyPlan['rows'],criteria?:Config,direct=false){
  try{
   const explicit=direct||!!criteria?.focus
   const eligible=rows.filter(({item})=>canStudy(item,criteria?.access)&&(explicit||!manuallyCompleted(profile.meta,item)))
   if(!eligible.length){notify('지금 학습할 수 있는 문제가 없어요. 다른 표현을 골라 주세요.');return}
   const queue=eligible.map(({item,type,gap,gapLength,bridge})=>{
    // Even in a mixed review, a verified question has verified options.
    const access=criteria?.access??(materialState(item)==='verified'?'verified':'preview')
    const q=question(item,type,bank,0,gap,gapLength,access)
    if(bridge)markBridge(q)
    return explicit?practiceQuestion(q,item,profile.meta):q
   })
   const s=begin(title,queue,criteria?.size===0?'endless':'normal',[],criteria?.types,criteria?.grade??profile.prefs.config.grade??profile.prefs.assessed??0)
   if(criteria)assignScope(s,criteria)
   if(eligible.length<rows.length)notify('수정 중인 문제를 제외하고 '+queue.length+'문제를 시작해요.')
   launch(s)
  }catch(e){notify((e as Error).message)}
 }
 const diagnose=()=>{
  try{launch(begin('어휘 실력 진단',[testQuestion(baseItems,1,[])],'test'))}
  catch(e){setOverlay(null);notify((e as Error).message)}
 }
 const openList=(list:Item[],view:'cards'|'player')=>{
  setPlaylist(rememberList(makeList(account.id,view,list)))
  setOverlay(null)
  go(view)
 }
 const timerKey=useRef(uid())
 const generation=epoch.current
 // A reset, a replaced backup or a different account starts a new visit.
 const view=useMemo(()=>({generation,fields:new Map<string,unknown>(),positions:new Map<string,ReadingPoint>(),review:''}),[generation,account.id])
 const tick=useCallback((days:Record<string,number>,target?:TimeTarget)=>{
  if(generation!==epoch.current)return
  update(p=>creditTime(p,timerKey.current,days,target))
 },[update,generation])
 const onRoute=useCallback(()=>{
  setRoute(getRoute())
  setOverlay(null)
  window.scrollTo(0,0)
  silence()
 },[])
 // Keep private folder names out of URLs. The bookmark identifies its current
 // folder across a reload, and only the originating profile can follow it.
 function openFolder(item:Item){
  const session=route.page==='study'?route.id:undefined
  history.pushState({bookmark:{owner:account.id,item:item.id,session}},'','#words/folder')
  onRoute()
 }
 useEffect(()=>{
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
 },[onRoute])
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
 return {route,view,profile,storedProfile,update,replace,flush,importRecords,retrySave,changePrefs,changeMeta,toggleSave,items,bank,progress,active,start,diagnose,go,
  notify,notifyStored,overlay,setOverlay,time,online,openList,openFolder,playlist,tick,message,saveError,cloud,temporary}
}
type Controller=ReturnType<typeof useController>
const Context=createContext<Controller|null>(null)
export function Provider({initial,children,user=localAccount,temporary=false}:{initial:LocalSnapshot,children:ReactNode,user?:Account,temporary?:boolean}){
 const value=useController(initial,user,temporary)
 return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useCourse(){
 const {bank,progress,profile:{prefs}}=useApp()
 const {level,grade}=prefs.config
 return useMemo(()=>promotionFor(bank,progress,level,prefs.assessed,grade),[bank,progress,level,prefs.assessed,grade])
}

export function useApp(){
 const ctx=useContext(Context)
 if(!ctx)throw Error('Missing provider')
 return ctx
}
// Only confirm the exact profile whose write has completed. A pending server
// exchange says nothing about the state of the browser's local transaction.
export function useStoredHere(enabled:boolean){
 const {profile,flush,temporary,saveError}=useApp()
 const [stored,setStored]=useState<typeof profile>()
 const check=enabled&&!temporary&&!saveError
 useEffect(()=>{
   if(!check){setStored(undefined);return}
   let current=true
   void flush().then(()=>{if(current)setStored(profile)}).catch(()=>{})
   return ()=>{current=false}
 },[check,profile,flush])
 return check&&stored===profile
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
  const resume=()=>clock.setRunning(!document.hidden&&(!betaBuild||!document.getElementById('root')?.inert),performance.now())
  const interval=window.setInterval(pulse,1000)
  const events=['pointerdown','keydown','touchstart','scroll','input']
  for(const event of events)window.addEventListener(event,signal,{passive:true})
  window.addEventListener('dayling-pause',suspend)
  window.addEventListener('dayling-resume',resume)
  window.addEventListener('blur',suspend)
  window.addEventListener('focus',resume)
  window.addEventListener('pagehide',suspend)
  window.addEventListener('pageshow',resume)
  document.addEventListener('visibilitychange',resume)
  return ()=>{
    clearInterval(interval)
    current.current=null
    for(const event of events)window.removeEventListener(event,signal)
    window.removeEventListener('dayling-pause',suspend)
   window.removeEventListener('dayling-resume',resume)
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
