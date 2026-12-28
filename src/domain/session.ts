import {answerId} from './courseRecords'
import {gradeLimit} from '../beta/edition'
import {issuedEdition} from './editions'
import { type Profile, type Session, type Attempt, type Item,type Question } from './model'
import { recordedItem,senseSnapshot } from './senses'
import { manuallyCompleted } from './manualMastery'
import { asWords,check } from './grade'
import {testQuestion} from './plan'
import {independent} from './progress'
import {autoRetry,completedQuestion,extend,lastRetries,pendingLesson,recordsFor,repeatQuestion} from './lessonQueue'
export {recordsFor} from './lessonQueue'

import { setSession } from './start'
export { begin, setSession } from './start'

export function edit(p:Profile,id:string,patch:Partial<Session>){
 const s=p.sessions[id]
 if(!s||s.finished)return p
 return setSession(p,{...s,...patch,updated:Date.now()})
}
// Keep the wording and answer key that were shown when a question was issued.
export function askedItem(item:Item,q:Question):Item{
 return q.personal&&item.id.startsWith('user-')?{...item,...q.personal}:recordedItem(issuedEdition(item,q),q.sense)
}
export const answer=(s:Session,item:Item)=>s.queue[s.cursor].type==='order'?s.order.map(i=>asWords(item.en)[i]).join(' '):s.draft.trim()

export function submit(p:Profile,id:string,qid:string,item:Item,reveal=false,now=Date.now(),bank?:Item[]):Profile{
 const s=p.sessions[id]
 if(!s||s.finished||s.submitted)return p
 const q=s.queue[s.cursor]
 item=askedItem(item,q)
 const value=answer(s,item)
 if(q.id!==qid||q.item!==item.id||(!reveal&&!value))return p
 if(s.mode!=='test'&&(!q.practiceCompleted||q.retry)&&manuallyCompleted(p.meta,item))return p
 // Two submissions can share a millisecond. The retry must always follow the first attempt.
 if(s.cursor>0){
  const previous=s.queue[s.cursor-1].id
  const prior=Object.values(p.attempts).find(a=>a.qid===previous)
  if(prior)now=Math.max(now,prior.time+1)
 }
 const hint=s.hints.length>0||reveal
 const result=reveal?'revealed':check(item,q,value,p.prefs.strict,bank)
 const a:Attempt={id:answerId(q),item:q.item,...(q.edition?{edition:q.edition}:{}),...(q.sense?{sense:q.sense}:senseSnapshot(item)),qid,session:id,type:q.type,duration:s.activeSeconds,assessment:s.mode==='test',retry:q.retry,answer:value,time:now,updated:now,result,hint,
  rating:result!=='correct'?1:hint?2:3}
 return setSession({...p,attempts:{...p.attempts,[a.id]:a}},{...s,submitted:a.id,updated:now})
}
export function adjust(p:Profile,id:string,rating:Attempt['rating']){
 const a=p.attempts[id]
 if(!a||a.assessment||(a.retry&&a.result!=='self'))return p
 if(a.result!=='self'&&(a.result!=='correct'||rating===1))return p
 const now=Date.now()
 const changed={...a,updated:now,rating,...(a.result==='self'?{selfOK:rating!==1}:{})}
 return {...p,attempts:{...p.attempts,[id]:changed}}
}
export function finish(p:Profile,id:string,now=Date.now()){
 return edit(p,id,{finished:now})
}
export function next(p:Profile,id:string,submitted:string,bank:Item[],now=Date.now()):Profile{
 const current=p.sessions[id]
 if(!current||current.finished||current.submitted!==submitted)return p
 let s=pendingLesson(current,p,bank,now)
 const a=p.attempts[submitted]
 if(!a||(a.result==='self'&&a.selfOK===undefined))return p
 const queue=[...s.queue]
 const q=queue[s.cursor]
 const cursor=s.cursor+1
 let {finalRound,estimate,total}=s
 if(s.mode==='test'){
   const records=recordsFor(p,id)
   const delta=independent(a)?1:-1
   estimate=Math.max(0,Math.min(gradeLimit,estimate+delta))
   if(cursor<total) queue.push(testQuestion(bank,estimate,queue.map(t=>t.item)))
   else {
    // Use the second half of the staircase, after initial calibration.
    const path=records.reduce((prev,r)=>[...prev,Math.min(gradeLimit,Math.max(0,prev.at(-1)!+(independent(r)?1:-1)))],[1])
    estimate=Math.round(path.slice(-7).reduce((n,v)=>n+v,0)/7)
    p={...p,prefs:{...p.prefs,updated:now,assessed:estimate,assessedAt:now}}
   }
 }else{
  const remaining=s.criteria?.focus==='remaining'||s.criteria?.focus==='carry'
  if((s.mode==='endless'&&queue.length-cursor<=4)||(remaining&&queue.length===cursor&&total<(s.criteria?.remainingTotal??0))){
    const batch=extend(s,bank,p,now)
    if(batch.criteria!==s.criteria)s={...s,criteria:batch.criteria}
    queue.push(...batch.questions)
    total+=batch.questions.length
  }
  const failure=a.rating===1
  if(!remaining&&!q.retry&&failure&&!finalRound&&autoRetry(s,q)&&!completedQuestion(p,q,bank)){
   let gap=0
   const different=new Set<string>()
   while(different.size<3&&gap<5&&cursor+gap<queue.length){
    const item=queue[cursor+gap++].item
    if(item!==q.item)different.add(item)
   }
   if(different.size===3)queue.splice(cursor+gap,0,repeatQuestion(q,1))
  }
  if(!remaining&&cursor===queue.length&&!finalRound){
    finalRound=true
    lastRetries(p,id,queue,bank)
  }
 }
 const done=cursor>=queue.length
 return setSession(p,{...s,updated:Math.max(now,s.updated),estimate,queue:queue.length===s.queue.length?s.queue:queue,finalRound,total,
   ...(done?{finished:now}:{cursor,draft:'',order:[],hints:[],submitted:null,activeSeconds:0})})
}
