import {dateKey,type Profile,type Attempt,type Item,type Question} from './model'
import {type Track} from './progress'
import {inSense} from './senses'
import {askedItem} from './session'
import {blankPrompt,fitsBlank} from './blank'
import {asWords,solutions} from './grade'

const questions=new WeakMap<Question[],Map<string,Question>>()
export function sourceQuestion(p:Profile,a:Attempt){
  const queue=p.sessions[a.session]?.queue
  if(!queue)return
  let index=questions.get(queue)
  if(!index){
    index=new Map(queue.map(q=>[q.id,q]))
    questions.set(queue,index)
  }
  return index.get(a.qid)
}
export function correction(p:Profile,item:Item,a:Attempt){
  const q=sourceQuestion(p,a)
  const original=q?askedItem(item,q):inSense(item,a.sense)
  const words=asWords(original.en)
  const isBlank=q?.type==='blank'&&fitsBlank(words,q)
  const answer=q&&(q.type!=='blank'||isBlank)?solutions(original,q)[0]:undefined
  const sentence=isBlank?blankPrompt(words,q):original.en
  return {original,answer,sentence}
}
export type ReviewFilter={query:string,date:string,kind:string,level:string,skill:string,star:boolean}
const searchable=(value:string)=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase().replace(/[’‘]/g,"'")
export function reviewRows(tracks:Track[],p:Profile,items:Map<string,Item>,errorsOnly:boolean,filter:ReviewFilter){
 const {kind,date,level,skill,star}=filter
 const query=searchable(filter.query)
 return tracks.flatMap(track=>{
   const base=items.get(track.item)
   const meta=p.meta[track.item]
   if(!base||level&&base.level!==+level||skill&&track.skill!==+skill||star&&!meta?.favorite)return []
   const general=!query||[base.en,meta?.memo].some(value=>value&&searchable(value).includes(query))
   // Date, task, sense and wrong answer must describe the same attempt.
   const matches=(a:Attempt)=>{
    if(kind&&a.type!==kind||date&&dateKey(a.time)!==date)return false
    if(general)return true
    const original=base.id.startsWith('user-')?sourceQuestion(p,a)?.personal:undefined
    return [a.answer,a.sense??base.ko,original?.ko,original?.en].some(value=>value&&searchable(value).includes(query))
   }
   const log=(errorsOnly?track.errors:track.attempts).filter(matches)
   const selected=log.at(-1)
   if(!selected)return []
   const item=inSense(base,selected.sense)
   return [{track,item,selected,errors:errorsOnly?log:track.errors.filter(matches)}]
 })
}
