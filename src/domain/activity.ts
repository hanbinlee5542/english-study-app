import {dateKey,type Profile} from './model'

export const IDLE_AFTER=60_000
const MAX_TICK_GAP=4_000
const CHECKPOINT=5_000
type Totals=Record<string,number>
export type TimeTarget={session:string,question:string}

// Time deltas use the monotonic clock. Calendar keys use local dates even on DST transitions.
export function elapsedByDay(milliseconds:number,end=Date.now()):Totals{
 const byDay:Totals={}
 if(!Number.isFinite(milliseconds)||milliseconds<=0)return byDay
 let next=Math.round(end)
 const start=next-Math.round(milliseconds)
 while(next>start){
   const stamp=new Date(next-1)
   const key=dateKey(stamp)
   const from=Math.max(start,stamp.setHours(0,0,0,0))
   byDay[key]=(next-from)/1000
   next=from
 }
 return byDay
}

function rounded(n:number){return Math.round(n*1000)/1000}

export function creditTime(p:Profile,source:string,days:Totals,target?:TimeTarget):Profile{
 const total=Object.values(days).reduce((sum,value)=>sum+value,0)
 if(!Number.isFinite(total)||total<=0||target&&!p.sessions[target.session])return p
 const seconds={...p.seconds}
 for(const [day,value] of Object.entries(days)){
  const key=day+'-'+source
  seconds[key]=rounded((seconds[key]??0)+value)
 }
 const s=target&&p.sessions[target.session]
 if(!s||s.finished||s.submitted||s.queue[s.cursor]?.id!==target?.question)return {...p,seconds}
 // A cleanup callback for the previous question must never increase the next response time.
 return {...p,seconds,sessions:{...p.sessions,[s.id]:{...s,activeSeconds:rounded(s.activeSeconds+total)}}}
}

export class StudyClock {
 private last:number
 private expires:number
 private running:boolean
 private pending:Totals={}
 private milliseconds=0
 constructor(now:number,visible:boolean,private save:(days:Totals)=>void){
  this.last=now
  this.expires=now+IDLE_AFTER
  this.running=visible
 }
 advance(now:number,end=Date.now()){
   const step=now-this.last
   const elapsed=Math.min(now,this.expires)-this.last
   this.last=now
   if(!this.running||step>MAX_TICK_GAP||elapsed<=0)return
   const days=elapsedByDay(elapsed,end-(step-elapsed))
   for(const [day,seconds] of Object.entries(days)){
    this.pending[day]=rounded((this.pending[day]??0)+seconds)
   }
   this.milliseconds+=elapsed
   if(this.milliseconds>=CHECKPOINT)this.flush()
 }
 interact(now:number){
   this.advance(now)
   this.expires=now+IDLE_AFTER
 }
 setRunning(visible:boolean,now:number){
   this.advance(now)
   if(visible&&!this.running)this.expires=now+IDLE_AFTER
   this.running=visible
   if(!visible)this.flush()
 }
 flush(){
   if(!this.milliseconds)return
   const days=this.pending
   this.pending={}
   this.milliseconds=0
   this.save(days)
 }
}
