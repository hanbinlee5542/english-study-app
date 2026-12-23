import { dateKey,shift,skillOf,skills,type Profile,type Item,pct } from './model'
import { dailyTime,first,type Progress,streak,summarize } from './progress'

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
export function statsFor(p:Profile,progress:Progress,items:Map<string,Item>,time:number,period:number){
 const from=+periodBounds(time,period)
 const previous=+periodBounds(time,period,-1)
 const log=progress.all.filter(a=>a.time>=from&&a.time<=time)
 const before=progress.all.filter(a=>a.time>=previous&&a.time<from)
 const summary=summarize(log),prev=summarize(before)
 const days=new Set(log.map(a=>dateKey(a.time)))
 const byDay=dailyTime(p.seconds)
 const sum=(min:number,max:number)=>Object.entries(byDay).filter(([key])=>dateKey(min)<=key&&key<dateKey(max)).reduce((n,[,s])=>n+s,0)
 const seconds=sum(from,+shift(time,1))
 const prevSeconds=sum(previous,from)
 const skillStats=skills.map((name,i)=>{
  const current=summarize(log.filter(a=>skillOf[a.type]===i))
  const last=summarize(before.filter(a=>skillOf[a.type]===i))
  return {name,...current,delta:current.rate!==null&&last.rate!==null?current.rate-last.rate:null}
 })
 const learned=[...new Set(log.filter(first).map(a=>a.item))]
 const mastered=learned.filter(id=>(p.meta[id]?.manual??progress.states.get(id)??0)>=4).length
 const weak=progress.wrong.filter(t=>t.errors.some(a=>a.time>=from)).sort((a,b)=>b.errors.length-a.errors.length)
 const weakGrammar=new Set(weak.map(t=>items.get(t.item)?.grammar).filter((g):g is string=>!!g))
 const streaks=streak(progress.days,time)
 return {summary,prev,days,byDay,seconds,prevSeconds,skillStats,learned,mastered,
  mastery:pct(mastered,learned.length),weak,weakGrammar,streaks}
}
export function monthDates(view:Date){
 const year=view.getFullYear(),month=view.getMonth()
 const first=new Date(year,month,1)
 return [...Array.from({length:(first.getDay()+6)%7},()=>null),
 ...Array.from({length:new Date(year,month+1,0).getDate()},(_,i)=>new Date(year,month,i+1))]
}
