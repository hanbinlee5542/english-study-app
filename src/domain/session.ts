import { type Profile, type Session, type Attempt, type Task, type Item,type Question,uid } from './model'
import { inSense } from './senses'
import { asWords,check } from './grade'
import { filterItems,plan,question,shuffle,testQuestion,useable } from './plan'
import { buildProgress,dedupedAttempts,independent,summarize } from './progress'

export function begin(title:string,queue:Question[],mode:Session['mode']='normal',pool:string[]=[],types:Task[]=[],estimate=1):Session{
 const now=Date.now()
 if(!queue.length)throw new Error('조건에 맞는 문제가 없어요.')
 return {id:uid(),title,queue,mode,pool,types,cursor:0,started:now,updated:now,finished:0,
  draft:'',order:[],hints:[],submitted:null,total:mode==='test'?14:queue.length,estimate,activeSeconds:0,finalRound:false}
}
export function setSession(p:Profile,s:Session):Profile{
 return {...p,sessions:{...p.sessions,[s.id]:s}}
}
export function edit(p:Profile,id:string,patch:Partial<Session>){
 const s=p.sessions[id]
 if(!s||s.finished)return p
 return setSession(p,{...s,...patch,updated:Date.now()})
}
// The answer key for a personal entry stays stable while a set is in progress.
export function askedItem(item:Item,q:Question):Item{
 return q.personal&&item.id.startsWith('user-')?{...item,...q.personal}:inSense(item,q.sense)
}
export const answer=(s:Session,item:Item)=>s.queue[s.cursor].type==='order'?s.order.map(i=>asWords(item.en)[i]).join(' '):s.draft.trim()

export function submit(p:Profile,id:string,qid:string,item:Item,reveal=false,now=Date.now()):Profile{
 const s=p.sessions[id]
 if(!s||s.finished||s.submitted)return p
 const q=s.queue[s.cursor]
 item=askedItem(item,q)
 const value=answer(s,item)
 if(q.id!==qid||q.item!==item.id||(!reveal&&!value))return p
 // Two submissions can share a millisecond. The retry must always follow the first attempt.
 if(s.cursor>0){
  const previous=s.queue[s.cursor-1].id
  const prior=Object.values(p.attempts).find(a=>a.qid===previous)
  if(prior)now=Math.max(now,prior.time+1)
 }
 const hint=s.hints.length>0||reveal
 const result=reveal?'revealed':check(item,q,value,p.prefs.strict)
 const easy=s.activeSeconds>0&&s.activeSeconds<4&&Object.values(p.attempts).some(a=>a.item===q.item&&a.type===q.type&&independent(a))
 const a:Attempt={id:uid(),item:q.item,...(q.sense?{sense:q.sense}:{}),qid,session:id,type:q.type,duration:s.activeSeconds,assessment:s.mode==='test',retry:q.retry,answer:value,time:now,updated:now,result,hint,
  rating:result!=='correct'?1:hint?2:easy?4:3}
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
export const recordsFor=(p:Profile,id:string)=>dedupedAttempts(p.attempts).filter(a=>a.session===id)
function repeatQuestion(q:Question,retry:number){
 return {...q,id:uid(),retry,words:shuffle(q.words),choices:shuffle(q.choices)}
}
function extend(s:Session,bank:Item[],p:Profile,now:number){
 const config=s.criteria
 let available:Item[]
 if(config)available=filterItems(bank,config)
 else{
   const ids=new Set(s.pool)
   available=bank.filter(i=>ids.has(i.id)&&s.types.some(t=>useable(i,t))).map(i=>inSense(i,s.poolSenses?.[i.id]))
 }
 if(!available.length)return []
 const recent=new Set(available.length===1?[]:s.queue.slice(-Math.min(12,available.length-1)).map(q=>q.item))
 const notRecent=available.filter(i=>!recent.has(i.id))
 const pool=notRecent.length?notRecent:available
 const result=plan({pool,types:s.types,size:Math.min(pool.length,10),ratio:config?.review??-1,
     meta:p.meta,grade:s.estimate,progress:buildProgress(p.attempts),now,scope:config})
 return result.rows.map(({item,type})=>question(item,type,bank))
}
export function next(p:Profile,id:string,submitted:string,bank:Item[],now=Date.now()):Profile{
 const s=p.sessions[id]
 if(!s||s.finished||s.submitted!==submitted)return p
 const a=p.attempts[submitted]
 if(!a||(a.result==='self'&&a.selfOK===undefined))return p
 const queue=[...s.queue]
 const q=queue[s.cursor]
 const cursor=s.cursor+1
 let {finalRound,estimate,total}=s
 if(s.mode==='test'){
   const records=recordsFor(p,id)
   const delta=independent(a)?1:-1
   estimate=Math.max(0,Math.min(6,estimate+delta))
   if(cursor<total) queue.push(testQuestion(bank,estimate,queue.map(t=>t.item)))
   else {
    // Use the second half of the staircase, after initial calibration.
    const path=records.reduce((prev,r)=>[...prev,Math.min(6,Math.max(0,prev.at(-1)!+(independent(r)?1:-1)))],[1])
    estimate=Math.round(path.slice(-7).reduce((n,v)=>n+v,0)/7)
    p={...p,prefs:{...p.prefs,updated:now,assessed:estimate,assessedAt:now}}
   }
 }else{
  if(s.mode==='endless'&&queue.length-cursor<=4){
    const more=extend(s,bank,p,now)
    queue.push(...more)
    total+=more.length
  }
  const failure=a.rating===1
  if(!q.retry&&failure&&!finalRound){
   let gap=0
   const different=new Set<string>()
   while(different.size<3&&gap<5&&cursor+gap<queue.length){
    const item=queue[cursor+gap++].item
    if(item!==q.item)different.add(item)
   }
   if(different.size===3)queue.splice(cursor+gap,0,repeatQuestion(q,1))
  }
  if(cursor===queue.length&&!finalRound){
    finalRound=true
    const {unresolved}=summarize(recordsFor(p,id))
    for(const missed of unresolved){
      const original=queue.find(t=>t.id===missed.qid)
      if(!original)continue
      queue.push(repeatQuestion(original,2))
    }
  }
 }
 const done=cursor>=queue.length
 return setSession(p,{...s,updated:now,estimate,queue:queue.length===s.queue.length?s.queue:queue,finalRound,total,
   ...(done?{finished:now}:{cursor,draft:'',order:[],hints:[],submitted:null,activeSeconds:0})})
}
