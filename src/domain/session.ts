import {gradeLimit} from '../beta/edition'
import {issuedEdition} from './editions'
import { type Profile, type Session, type Attempt, type Item,type Question,uid } from './model'
import { recordedItem,senseSnapshot } from './senses'
import { manuallyCompleted } from './manualMastery'
import { asWords,check } from './grade'
import { filterItems,plan,question,shuffle,testQuestion,useable } from './plan'
import {promotionFor} from './promotion'
import { buildProgress,dedupedAttempts,independent,summarize } from './progress'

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
 // Two submissions can share a millisecond. The retry must always follow the first attempt.
 if(s.cursor>0){
  const previous=s.queue[s.cursor-1].id
  const prior=Object.values(p.attempts).find(a=>a.qid===previous)
  if(prior)now=Math.max(now,prior.time+1)
 }
 const hint=s.hints.length>0||reveal
 const result=reveal?'revealed':check(item,q,value,p.prefs.strict,bank)
 const a:Attempt={id:uid(),item:q.item,...(q.edition?{edition:q.edition}:{}),...(q.sense?{sense:q.sense}:senseSnapshot(item)),qid,session:id,type:q.type,duration:s.activeSeconds,assessment:s.mode==='test',retry:q.retry,answer:value,time:now,updated:now,result,hint,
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
export const recordsFor=(p:Profile,id:string)=>dedupedAttempts(p.attempts).filter(a=>a.session===id)
function repeatQuestion(q:Question,retry:number){
 return {...q,id:uid(),retry,words:shuffle(q.words),choices:shuffle(q.choices)}
}
function extend(s:Session,bank:Item[],p:Profile,now:number){
 const config=s.criteria
 if(config?.access==='verified'&&config.grade!==null&&config.review===-1){
   const progress=buildProgress(p.attempts)
   const grade=config.autoGrade&&!config.focus&&!config.topic&&!config.query.trim()
     ?promotionFor(bank,progress,config.level,p.prefs.assessed).grade:config.grade
   const scope={...config,grade}
   const onlyNew=config.focus==='remaining'
   const pool=filterItems(bank,scope,onlyNew?undefined:p.meta)
   const result=plan({bank,pool,types:s.types,size:onlyNew?20:10,ratio:-1,grade,
     meta:p.meta,progress,now,scope,prior:s.queue,reserved:s.queue.slice(s.cursor+1)})
   return result.rows.map(({item,type})=>question(item,type,bank,0,undefined,undefined,scope.access))
 }
 let available:Item[]
 if(config)available=filterItems(bank,config,p.meta)
 else{
   const ids=new Set(s.pool)
   available=bank.filter(i=>ids.has(i.id)&&s.types.some(t=>useable(i,t))).map(i=>recordedItem(i,s.poolSenses?.[i.id])).filter(i=>!manuallyCompleted(p.meta,i))
 }
 if(!available.length)return []
 const recent=new Set(available.length===1?[]:s.queue.slice(-Math.min(12,available.length-1)).map(q=>q.item))
 const notRecent=available.filter(i=>!recent.has(i.id))
 const pool=notRecent.length?notRecent:available
 const result=plan({pool,types:s.types,size:Math.min(pool.length,10),ratio:config?.review??-1,
     meta:p.meta,grade:s.estimate,progress:buildProgress(p.attempts),now,scope:config,prior:s.queue})
 return result.rows.map(({item,type})=>question(item,type,bank,0,undefined,undefined,config?.access))
}
export function next(p:Profile,id:string,submitted:string,bank:Item[],now=Date.now()):Profile{
 const s=p.sessions[id]
 if(!s||s.finished||s.submitted!==submitted)return p
 const a=p.attempts[submitted]
 if(!a||(a.result==='self'&&a.selfOK===undefined))return p
 const queue=[...s.queue]
 const q=queue[s.cursor]
 const cursor=s.cursor+1
 let pruned=false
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
  const completed=(question:Question)=>{
   const m=p.meta[question.item]
   if(!m||m.manual!==4&&!m.manualBySense?.length)return false
   const base=bank.find(i=>i.id===question.item)
   return !!base&&manuallyCompleted(p.meta,recordedItem(base,question.sense))
  }
  // Never remove answered questions. Prune at advance time so the learner can
  // still undo completion while looking at the answer.
  for(let n=queue.length-1;n>=cursor;n--){
   if((s.mode==='endless'||queue[n].retry)&&completed(queue[n])){
    if(!queue[n].retry)total--
    queue.splice(n,1)
    pruned=true
   }
  }
  const remaining=s.criteria?.focus==='remaining'
  if((s.mode==='endless'&&queue.length-cursor<=4)||(remaining&&queue.length===cursor&&total<(s.criteria?.remainingTotal??0))){
    const more=extend(pruned?{...s,queue,total}:s,bank,p,now)
    queue.push(...more)
    total+=more.length
  }
  const failure=a.rating===1
  if(!remaining&&!q.retry&&failure&&!finalRound&&!completed(q)){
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
    const {unresolved}=summarize(recordsFor(p,id))
    for(const missed of unresolved){
      const original=queue.find(t=>t.id===missed.qid)
      if(!original||completed(original))continue
      queue.push(repeatQuestion(original,2))
    }
  }
 }
 const done=cursor>=queue.length
 return setSession(p,{...s,updated:now,estimate,queue:!pruned&&queue.length===s.queue.length?s.queue:queue,finalRound,total,
   ...(done?{finished:now}:{cursor,draft:'',order:[],hints:[],submitted:null,activeSeconds:0})})
}
