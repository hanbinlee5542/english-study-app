import { expect,type Page } from '@playwright/test'
import {studyConnection,waitForOfflinePack} from './offline'
import {unpack} from '../src/storage/parts'
import { begin,setSession } from '../src/domain/session'
import { emptyMeta,initialProfile,taskLabel,type Item,type Task,type Profile } from '../src/domain/model'
import { question } from '../src/domain/plan'

export const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
export const word:Item={id:'base-coffee',en:'coffee',ko:'커피',level:1,topic:'음식',grade:1}
export const sentence:Item={id:'base-i-like-coffee',en:'I like coffee.',ko:'저는 커피를 좋아해요.',level:3,topic:'일상',grade:1,picture:'coffee'}
export const coffee:Item={...sentence,id:'base-the-coffee-is-hot',en:'The coffee is hot.',ko:'커피가 뜨거워요.'}
export const getItem=(type:Task)=>type==='describe'?coffee:['spelling','meaning','choice'].includes(type)?word:sentence
export const wrong='I do not like coffee.'
export const voice='I like coffee.'

export async function seed(page:Page,type:Task,item=getItem(type),lead?:Task|{item:Item,type:Task},gapLength?:number){
 const bank=[item,...['사과','문','고양이','소년'].map((ko,i)=>({...item,ko,id:'d'+i,en:'word'+i}))]
 const q=question(item,type,bank)
 if(type==='blank'){q.gap=1;if(gapLength)q.gapLength=gapLength}
 const first=typeof lead==='string'?{item,type:lead}:lead
 const s=begin(first?.type==='dictate'?'짧은 문장 받아쓰기':'11종 채점',first?[question(first.item,first.type,bank),q]:[q])
 const profile=setSession(initialProfile(),s)
 if(item.id.startsWith('user-'))profile.meta[item.id]={...emptyMeta(),updated:Date.now(),saved:true,custom:item}
 await page.addInitScript(()=>{
  const w=window as unknown as {testSpeech:string,testSound:string[],testAborts:number}
  w.testSpeech=''
  w.testSound=[]
  w.testAborts=0
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {
   constructor(public text:string){}
  }})
  Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{localService:true,lang:'en-US',voiceURI:'en'}],
    speak:(u:{text:string,onstart:()=>void,onend:()=>void})=>{w.testSound.push(u.text);u.onstart();setTimeout(()=>u.onend(),60)},
    cancel:()=>{},addEventListener:()=>{},removeEventListener:()=>{}
  }})
  Object.defineProperty(window,'SpeechRecognition',{value:class {
    onresult?:(event:unknown)=>void
    onend?:()=>void
    start(){if(w.testSpeech==='hold')return;setTimeout(()=>{this.onresult?.({results:[[{transcript:w.testSpeech}]]});this.onend?.()},80)}
    stop(){this.onend?.()}
    abort(){w.testAborts++}
  }})
 })
 await restoreGuest(page,profile,s.id)
 // Loading the local word and lesson packs precedes the exercise itself.
 await page.locator('.badges').waitFor({state:'visible',timeout:20000})
 await expect(page.locator('.badges')).toContainText(taskLabel(first?.type??type))
 return s.id
}

export async function restoreGuest(page:Page,profile:Profile,id:string,restoreStudy=false){
 await page.goto('/')
 await page.locator('.dashboard').waitFor()
 await page.evaluate(async(p)=>{
  const open=indexedDB.open('dayling')
  await new Promise<void>((resolve,reject)=>{
   open.onsuccess=()=>{
    const tx=open.result.transaction('profiles','readwrite')
    tx.objectStore('profiles').put(p,'guest')
    tx.oncomplete=()=>{open.result.close();resolve()}
    tx.onerror=()=>reject(tx.error)
   }
  })
 },profile)
 // Replacing the whole document is how this fixture injects a lesson.
 // In the app the equivalent transition is a hash change in the same tab.
 await waitForOfflinePack(page)
 if(restoreStudy)await studyConnection(page.context())
 await page.goto('/?fixture=1#study/'+id)
}

export async function guest(page:Page):Promise<Profile>{
 const parts=await page.evaluate(async()=>{
   const open=indexedDB.open('dayling')
   return new Promise<Parameters<typeof unpack>[1]>((resolve,reject)=>{
    open.onsuccess=()=>{
      const read=open.result.transaction('profiles').objectStore('profiles').getAll(IDBKeyRange.bound(['guest'],['guest',[]]))
      read.onsuccess=()=>{open.result.close();resolve(read.result)}
      read.onerror=()=>reject(read.error)
    }
   })
 })
 return unpack(null,parts)
}
