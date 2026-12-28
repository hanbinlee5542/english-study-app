import { createEmptyCard, fsrs, type Card } from 'ts-fsrs'
import { type Attempt, type Item, type Profile, type Task, dateKey, shift, pct, skillOf } from './model'
import {recordedSense} from './legacySenses'

const scheduler=fsrs({request_retention:0.9,enable_fuzz:false})
export const independent=(a:Attempt)=>a.result==='correct'&&!a.hint
export const first=(a:Attempt)=>!a.retry&&!a.assessment
export const compare=(a:Attempt,b:Attempt)=>a.time-b.time||a.id.localeCompare(b.id)
export function dedupedAttempts(records:Record<string,Attempt>){
 const seen=new Set<string>()
 return Object.values(records).sort(compare).filter(a=>{
   if(seen.has(a.qid))return false
   seen.add(a.qid)
   return true
 })
}
export const reviewKey=(a:Pick<Attempt,'item'|'session'|'type'|'sense'>)=>JSON.stringify([a.session,a.item,skillOf[a.type],recordedSense(a.item,a.sense)??''])
export function summarize(records:Attempt[]){
 const primary=records.filter(first)
 const eligible=primary.filter(a=>a.result!=='self')
 const correct=eligible.filter(independent).length
 const retry=records.filter(a=>a.retry>0)
 const fixed=new Set<string>()
 const pending=new Map<string,Attempt>()
 for(const a of records){
  if(a.assessment||a.result==='self'&&a.selfOK===undefined)continue
  const id=reviewKey(a)
  if(!a.retry&&a.rating===1){pending.set(id,a);fixed.delete(id)}
  if(a.retry&&(independent(a)||a.selfOK)){fixed.add(id);pending.delete(id)}
 }
 return {primary:primary.length,eligible:eligible.length,correct,rate:pct(correct,eligible.length),
  hinted:primary.filter(a=>a.hint).length, manual:primary.length-eligible.length,retry:retry.length, fixed:fixed.size, unresolved:[...pending.values()]}
}
export function masteryOf(attempts:Attempt[]){
 const entries=attempts.filter(a=>first(a)&&(a.result!=='self'||a.selfOK!==undefined))
 if(!entries.length)return 0
 if(entries.slice(-3).filter(a=>a.rating===1).length>=2)return 1
 // Mastery counts local learning dates, including a set resumed on another day.
 // Familiarity and the long-term milestone still count independent sessions.
 const run=new Set<string>(),correctDays=new Set<string>()
 let lastTime=0,reached=2
 for(const entry of entries){
   if(!independent(entry)){
    run.clear()
    correctDays.clear()
    reached=2
   }else{
    correctDays.add(dateKey(entry.time))
    if(correctDays.size>=3)reached=Math.max(reached,4)
    if(run.has(entry.session))continue
    const days=(entry.time-lastTime)/86400000
    run.add(entry.session)
    if(run.size>=4&&days>=30)reached=5
    else if(run.size>=2)reached=Math.max(3,reached)
    lastTime=entry.time
   }
 }
 return reached
}
export type Track={item:string,skill:number,card:Card,last:Task, attempts:Attempt[],errors:Attempt[],graduated:boolean}
// Only suggest a longer interval for consecutive independent answers. Review
// cards group several task types and senses, but the suggestion is more specific.
export function suggestEasy(track:Track|undefined,a:Attempt){
 if(!track||!independent(a)||!first(a)||a.rating!==3||a.updated!==a.time||a.duration<=0||a.duration>=4)return false
 if(track.attempts.at(-1)?.id!==a.id)return false
 const previous=track.attempts.at(-2)
 return !!previous&&previous.session!==a.session&&previous.type===a.type&&recordedSense(previous.item,previous.sense)===recordedSense(a.item,a.sense)&&
   previous.rating>=3&&independent(previous)
}
export type Progress=ReturnType<typeof buildProgress>
export function automaticMastery(item:Item,progress:Pick<Progress,'states'|'history'>){
 if(!item.senses?.length)return progress.states.get(item.id)??0
 const log=progress.history.get(item.id)
 if(!log)return 0
 const original=item.senses[0].ko
 return masteryOf(log.filter(a=>(recordedSense(a.item,a.sense)??original)===item.ko))
}
export function buildProgress(records:Profile['attempts'],decisions:Profile['prefs']['decisions']=[]){
 const all=dedupedAttempts(records)
 const history=new Map<string,Attempt[]>(), days=new Set<string>()
 const improving=new Map<string,string>()
 const tracks=new Map<string,Track>(),byItem=new Map<string,Track[]>()
 for(const a of all){
   days.add(dateKey(a.time))
   if(!first(a))continue
   const log=history.get(a.item)??[]
   log.push(a)
   history.set(a.item,log)
   if(a.result==='self'&&a.selfOK===undefined)continue
   const skill=skillOf[a.type],id=a.item+'|'+skill
   let track=tracks.get(id)
   if(!track){
    track={item:a.item,skill,last:a.type,card:createEmptyCard(a.time),attempts:[],errors:[],graduated:false}
    tracks.set(id,track)
    byItem.set(a.item,[...(byItem.get(a.item)??[]),track])
   }
   track.last=a.type
   track.attempts.push(a)
   track.card=scheduler.next(track.card,a.time,a.rating).card
   if(a.rating===1){
     track.errors.push(a)
     track.graduated=false
   }
   if(!independent(a))improving.delete(id)
   else if(track.errors.length&&!track.graduated&&a.session!==track.errors.at(-1)?.session){
     if(improving.has(id)&&improving.get(id)!==a.session)track.graduated=true
     else improving.set(id,a.session)
   }
 }
 const ordered=[...tracks.values()].sort((a,b)=>a.card.due.getTime()-b.card.due.getTime())
 const wrong=ordered.filter(t=>t.errors.length&&!t.graduated)
 const due=(now=Date.now())=>ordered.filter(t=>t.card.due.getTime()<=now)
 const states=new Map(Array.from(history,([id,entries])=>[id,masteryOf(entries)]))
 return {all,history,tracks,byItem,days,states,ordered,wrong,due,decisions}
}
export function streak(days:Set<string>,now=Date.now()){
 let d=days.has(dateKey(now))?new Date(now):shift(now,-1)
 let current=0,best=0,run=0,last=''
 while(days.has(dateKey(d))){current++;d=shift(d,-1)}
 for(const day of [...days].sort()){
  run=dateKey(shift(new Date(day+'T12:00'),-1))===last?run+1:1
  best=Math.max(best,run)
  last=day
 }
 return {current,best}
}
export function dailyTime(seconds:Profile['seconds']){
 const result:Record<string,number>={}
 for(const [key,value] of Object.entries(seconds)){
   const day=key.slice(0,10)
   result[day]=(result[day]??0)+value
 }
 return result
}
export function nextLabel(when:Date){
 const now=new Date()
 if(when<=now)return '지금'
 const min=Math.ceil((+when-+now)/60000)
 if(min<60)return min+'분 후'
 if(dateKey(when)===dateKey())return '오늘 '+when.toLocaleTimeString('ko-KR',{hour:'numeric',minute:'2-digit'})
 if(dateKey(when)===dateKey(shift(now,1)))return '내일'
 return (when.getMonth()+1)+'월 '+when.getDate()+'일'
}
