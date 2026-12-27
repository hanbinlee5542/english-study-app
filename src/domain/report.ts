import { dateKey,shift,skillOf,skills,type Profile,type Item,type Attempt,pct } from './model'
import {recordedItem} from './senses'
import { automaticMastery,dailyTime,first,type Progress,streak,summarize } from './progress'
import {manualFor} from './manualMastery'

export const periods=['오늘','주간','월간','연간','전체']
export function periodBounds(start:number|Date,index:number,n=0){
 const d=new Date(start)
 d.setHours(0,0,0,0)
 switch(index){
  case 0:return shift(d,n)
  case 1:return shift(d,-((d.getDay()+6)%7)+n*7)
  case 2:return new Date(d.getFullYear(),d.getMonth()+n,1)
  case 3:return new Date(d.getFullYear()+n,0,1)
  default:return new Date(0)
 }
}
// Scheduling is per skill. A report keeps the actual meaning of each missed question.
function openErrors(progress:Progress,items:Map<string,Item>,from:number,to:number){
 const grouped=new Map<string,{item:Item,skill:number,count:number,selected:Attempt}>()
 for(const track of progress.wrong){
  const base=items.get(track.item)
  if(!base)continue
  for(const attempt of track.errors){
   if(attempt.time<from||attempt.time>to)continue
   const item=recordedItem(base,attempt.sense)
   const key=JSON.stringify([item.id,track.skill,item.ko])
   const previous=grouped.get(key)
   grouped.set(key,{item,skill:track.skill,count:(previous?.count??0)+1,selected:attempt})
  }
 }
 return [...grouped.values()].sort((a,b)=>b.count-a.count||b.selected.time-a.selected.time)
}

export function statsFor(p:Profile,progress:Progress,items:Map<string,Item>,time:number,period:number){
 const from=+periodBounds(time,period)
 const previous=+periodBounds(time,period,-1)
 const log=progress.all.filter(a=>a.time>=from&&a.time<=time)
 const before=progress.all.filter(a=>a.time>=previous&&a.time<from)
 const summary=summarize(log),prev=summarize(before)
 const days=new Set(log.map(a=>dateKey(a.time)))
 const lastDays=new Set(before.map(a=>dateKey(a.time)))
 const byDay=dailyTime(p.seconds)
 const sum=(min:number,max:number)=>{
  const start=dateKey(min),end=dateKey(max)
  return Object.entries(byDay).reduce((n,[key,s])=>start<=key&&key<end?n+s:n,0)
 }
 const seconds=sum(from,+shift(time,1))
 const prevSeconds=sum(previous,from)
 const skillStats=skills.map((name,i)=>{
  const current=summarize(log.filter(a=>skillOf[a.type]===i))
  const last=summarize(before.filter(a=>skillOf[a.type]===i))
  return {name,...current,delta:current.rate!==null&&last.rate!==null?current.rate-last.rate:null}
 })
 const studied=new Map<string,number>()
 for(const a of log){
  if(!first(a))continue
  const base=items.get(a.item)
  const item=base&&recordedItem(base,a.sense)
  const key=item?.senses?.length?JSON.stringify([a.item,item.ko]):a.item
  if(studied.has(key))continue
  const m=p.meta[a.item]
  const state=item?manualFor(m,item)??automaticMastery(item,progress):m?.manual??progress.states.get(a.item)??0
  studied.set(key,state)
 }
 const learned=[...studied.keys()]
 const mastered=learned.filter(key=>studied.get(key)!>=4).length
 const weak=openErrors(progress,items,from,time)
 const streaks=streak(progress.days,time)
 return {summary,prev,days,lastDays,byDay,from,previous,seconds,prevSeconds,skillStats,learned,mastered,
  mastery:pct(mastered,learned.length),weak,streaks}
}
export function monthDates(view:Date){
 const year=view.getFullYear(),month=view.getMonth()
 const first=new Date(year,month,1)
 return [...Array.from({length:(first.getDay()+6)%7},()=>null),
 ...Array.from({length:new Date(year,month+1,0).getDate()},(_,i)=>new Date(year,month,i+1))]
}

export function monthSelection(view:Date,today:Date,days:Set<string>){
 if(view.getFullYear()===today.getFullYear()&&view.getMonth()===today.getMonth())return dateKey(today)
 const dates=monthDates(view)
 const latest=dates.reverse().find(date=>date&&days.has(dateKey(date)))
 return dateKey(latest??new Date(view.getFullYear(),view.getMonth(),1))
}
