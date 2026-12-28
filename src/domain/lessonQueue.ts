import {lessonScope,markBridge} from './courseRecords'
import {uid,type Profile,type Session,type Question,type Item} from './model'
import {recordedItem} from './senses'
import {manuallyCompleted} from './manualMastery'
import {filterItems,plan,question,practiceQuestion,shuffle,useable} from './plan'
import {promotionFor} from './promotion'
import {buildProgress,dedupedAttempts,summarize} from './progress'
import {automaticMix,needsMic,suggested} from './taskSupport'

export const recordsFor=(p:Profile,id:string)=>dedupedAttempts(p.attempts).filter(a=>a.session===id)
export function repeatQuestion(q:Question,retry:number){
 const {practiceCompleted,...prompt}=q
 return {...prompt,id:uid(),retry,words:shuffle(q.words),choices:shuffle(q.choices)}
}
export function extend(s:Session,bank:Item[],p:Profile,now:number){
 let config=lessonScope(s)
 const progress=buildProgress(p.attempts,p.prefs.decisions)
 // A legacy manual set used autoGrade=false. Follow the chosen starting
 // grade on refill too, but keep focused and search exercises in their scope.
 if(config?.access==='verified'&&config.grade!==null&&!config.focus&&!config.topic&&!config.query.trim()&&
    (config.autoGrade||p.prefs.config.grade===config.grade)){
  const {grade,start}=promotionFor(bank,progress,config.level,p.prefs.assessed,p.prefs.config.grade)
  if(config.grade!==grade||config.origin!==start||!config.autoGrade)config={...config,grade,origin:start,autoGrade:true}
 }
 if(config?.access==='verified'&&config.grade!==null&&config.review===-1){
   const scope=config
   const onlyNew=config.focus==='remaining'||config.focus==='carry'
   const pool=filterItems(bank,scope,onlyNew?undefined:p.meta)
   const result=plan({bank,pool,types:s.types,size:onlyNew?20:10,ratio:-1,grade:config.grade,
     meta:p.meta,progress,now,scope,prior:s.queue,reserved:s.queue.slice(s.cursor+1)})
   const questions=result.rows.map(({item,type,bridge})=>{
    const q=question(item,type,bank,0,undefined,undefined,scope.access)
    if(bridge)markBridge(q)
    return onlyNew?practiceQuestion(q,item,p.meta):q
   })
   return {questions,criteria:config.focus==='carry'?s.criteria:config}
 }
 let available:Item[]
 if(config)available=filterItems(bank,config,p.meta)
 else{
   const ids=new Set(s.pool)
   available=bank.filter(i=>ids.has(i.id)&&s.types.some(t=>useable(i,t))).map(i=>recordedItem(i,s.poolSenses?.[i.id])).filter(i=>!manuallyCompleted(p.meta,i))
 }
 if(!available.length)return {questions:[],criteria:config}
 const recent=new Set(available.length===1?[]:s.queue.slice(-Math.min(12,available.length-1)).map(q=>q.item))
 const notRecent=available.filter(i=>!recent.has(i.id))
 const pool=notRecent.length?notRecent:available
 const result=plan({pool,types:s.types,size:Math.min(pool.length,10),ratio:config?.review??-1,
     meta:p.meta,grade:config?.grade??s.estimate,progress,now,scope:config,prior:s.queue})
 const questions=result.rows.map(({item,type})=>question(item,type,bank,0,undefined,undefined,config?.access))
 return {questions,criteria:config}
}

type Index=ReadonlyMap<string,Item>
export function completedQuestion(p:Profile,q:Question,bank:Item[],items?:Index){
 const meta=p.meta[q.item]
 if(!meta||meta.manual!==4&&!meta.manualBySense?.length)return false
 const base=items?items.get(q.item):bank.find(i=>i.id===q.item)
 return !!base&&manuallyCompleted(p.meta,recordedItem(base,q.sense))
}

// Old recommendations included speaking. Change only unanswered prompts
// from that mix, never the type or identity of a previously scored question.
function optionalSpeech(s:Session,from:number,now:number){
 const config=s.criteria
 if(!config||(!config.types.some(needsMic)&&!s.types.some(needsMic))||!automaticMix(config))return s
 const types=suggested(config.level)
 const queue=s.queue.map((q,index):Question=>index<from||!needsMic(q.type)?q:
   {...q,id:uid(),type:config.level<=2?'spelling':'write',backup:q.type})
 return {...s,queue,types,criteria:{...config,types,manualTypes:false},updated:Math.max(now,s.updated+1)}
}

// Before v1.1.1 these deliberate practice paths did not mark individual
// questions. Upgrade only an already completed meaning chosen at launch.
function previousPractice(s:Session,from:number,p:Profile,bank:Item[],items?:Index){
 if(s.mode!=='normal'||!(s.criteria?.focus||!s.criteria&&
   (s.title==='집중 학습'||s.title==='단어장 학습'||s.total===1&&['오답노트','졸업 기록'].includes(s.title))))return s
 let queue=s.queue
 for(let i=from;i<queue.length;i++){
  const q=queue[i]
  if(q.retry||q.practiceCompleted||!p.meta[q.item]||p.meta[q.item].updated>s.started||!completedQuestion(p,q,bank,items))continue
  if(queue===s.queue)queue=[...queue]
  queue[i]={...q,practiceCompleted:true}
 }
 return queue===s.queue?s:{...s,queue,updated:s.updated+1}
}
// On accepting a promotion, the endless course starts at the new level on
// refill. Attempts, the visible explanation and explicit practice stay intact.
export function afterPromotion(p:Profile,level:number,grade:number):Profile{
 let sessions=p.sessions
 for(const s of Object.values(sessions)){
  const c=s.criteria
  if(s.finished||s.mode!=='endless'||!c?.autoGrade||c.level!==level||c.grade!==grade||
     c.focus||c.topic||c.query.trim()||c.access!=='verified'||!s.submitted)continue
  const queue=[...s.queue.slice(0,s.cursor+1),...s.queue.slice(s.cursor+1).filter(q=>q.retry)]
  if(queue.length===s.queue.length)continue
  if(sessions===p.sessions)sessions={...sessions}
  sessions[s.id]={...s,queue,total:s.total-(s.queue.length-queue.length),updated:Math.max(Date.now(),s.updated+1)}
 }
 return sessions===p.sessions?p:{...p,sessions}
}

export function autoRetry(s:Session,q:Question){
 return !needsMic(q.type)||!s.criteria||(!automaticMix(s.criteria)&&s.types.some(needsMic))
}

export function lastRetries(p:Profile,id:string,queue:Question[],bank:Item[],items?:Index){
 const {unresolved}=summarize(recordsFor(p,id))
 for(const missed of unresolved){
  const original=queue.find(t=>t.id===missed.qid)
  if(!original||!autoRetry(p.sessions[id],original)||completedQuestion(p,original,bank,items))continue
  queue.push(repeatQuestion(original,2))
 }
}

// A checked answer belongs to history even if the learner just marked it
// complete. Unanswered duplicates, short retries and last retries do not.
export function pendingLesson(s:Session,p:Profile,bank:Item[],now:number,items?:Index):Session{
 if(s.finished||s.mode==='test')return s
 const from=s.cursor+Number(!!s.submitted)
 s=optionalSpeech(s,from,now)
 s=previousPractice(s,from,p,bank,items)
 const skip=(q:Question)=>(q.retry>0||!q.practiceCompleted)&&completedQuestion(p,q,bank,items)
 let first=from
 while(first<s.queue.length&&!skip(s.queue[first]))first++
 if(first===s.queue.length)return s
 const queue=s.queue.slice(0,first)
 let total=s.total
 for(let i=first;i<s.queue.length;i++){
  const q=s.queue[i]
  if(!skip(q))queue.push(q)
  else if(!q.retry)total--
 }
 const remaining=s.criteria?.focus==='remaining'||s.criteria?.focus==='carry'
 const criteria=remaining&&s.criteria?.remainingTotal!=null?
   {...s.criteria,remainingTotal:Math.max(total,s.criteria.remainingTotal-(s.total-total))}:s.criteria
 const revised={...s,queue,total,criteria,updated:Math.max(now,s.updated+1)}
 if(first!==s.cursor)return revised
 // A synchronized completion can invalidate the *open* question before
 // submission. Never carry its partial answer, hints or timer to its successor.
 const clean={...revised,draft:'',order:[],hints:[],activeSeconds:0,submitted:null}
 if(queue.length===from&&!s.finalRound){
  if(s.mode==='endless'||remaining&&total<(criteria?.remainingTotal??0)){
   const batch=extend(clean,bank,p,now)
   clean.criteria=batch.criteria
   queue.push(...batch.questions)
   clean.total+=batch.questions.length
  }
  if(!remaining&&queue.length===from){
   clean.finalRound=true
   lastRetries(p,s.id,queue,bank,items)
  }
 }
 if(clean.total&&queue.length>from)return clean
 // Version 1 backups require at least one primary and a valid cursor. For
 // an untouched, fully retired set retain its first question as an archive
 // only. The finished flag prevents resume and no attempt is manufactured.
 if(!clean.total){
  clean.queue=[s.queue.find(q=>!q.retry)!]
  clean.total=1
 }
 return {...clean,finished:clean.updated,cursor:clean.queue.length-1}
}

export function reconcileLessons(p:Profile,bank:Item[],items:Index,now=Date.now()):Profile{
 let sessions=p.sessions
 for(const s of Object.values(p.sessions)){
  const lesson=pendingLesson(s,p,bank,now,items)
  if(lesson===s)continue
  if(sessions===p.sessions)sessions={...sessions}
  sessions[s.id]=lesson
 }
 return sessions===p.sessions?p:{...p,sessions}
}
