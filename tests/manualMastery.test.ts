import {it,expect} from 'vitest'
import {verify} from '../src/domain/backup'
import {emptyMeta,initialConfig,initialProfile,type Attempt,type Item,type Profile} from '../src/domain/model'
import {manualChange,manualFor,manuallyCompleted} from '../src/domain/manualMastery'
import {inSense} from '../src/domain/senses'
import {automaticMastery,buildProgress,masteryOf,summarize} from '../src/domain/progress'
import {statsFor} from '../src/domain/report'
import {folderCounts,masteryState} from '../src/domain/library'
import {filterItems,plan,practiceQuestion,question} from '../src/domain/plan'
import {reconcileLessons} from '../src/domain/lessonQueue'
import {adjust,begin,edit,next,setSession,submit} from '../src/domain/session'
import {applyPatch,changes,editMeta,mergeProfiles} from '../src/storage/merge'

const bank:Item={id:'base-bank',en:'bank',ko:'은행',grade:0,topic:'일상',level:1,
 senses:['은행','강둑'].map(ko=>({ko,grade:0,topic:'일상',topics:['일상'],meanings:[],pos:'명사',ipa:'bæŋk'}))}
const shore=inSense(bank,'강둑')
const time=(day:number)=>+new Date(2026,9,day,12)
function entry(day:number,patch:Partial<Attempt>={}):Attempt{
 const id=String(day)
 return {item:bank.id,sense:bank.ko,id,qid:id,session:id,time:time(day),updated:time(day),type:'spelling',duration:1,
  rating:3,result:'correct',answer:'bank',hint:false,assessment:false,retry:0,...patch}
}
function setManual(p:Profile,item:Item,state:number|null){
 return editMeta(p,item.id,manualChange(p.meta[item.id],item,state))
}

it('FB003 counts three local dates, ignores extra sets on the same day and restarts after a hint or miss',()=>{
 expect(masteryOf([entry(1),entry(2),entry(3)])).toBe(4)
 expect(masteryOf([entry(1),entry(3),entry(5)])).toBe(4)
 expect(masteryOf(Array.from({length:10},(_,i)=>entry(1,{session:String(i)})))).toBeLessThan(4)
 for(const reset of [entry(3,{hint:true}),entry(3,{result:'wrong',rating:1})]){
  const log=[entry(1),entry(2),reset,entry(4),entry(5)]
  expect(masteryOf(log)).toBeLessThan(4)
  expect(masteryOf([...log,entry(6)])).toBe(4)
 }
 const p=buildProgress({a:entry(1),b:entry(2),c:entry(3,{retry:1}),d:entry(4,{assessment:true})})
 expect(masteryOf(p.all)).toBeLessThan(4)
 expect(automaticMastery(bank,p)).toBeLessThan(4)
 expect(masteryOf([entry(1),entry(2),entry(3),entry(33)])).toBe(5)
})

it('FB003 updates just the requested meaning in stats and saved folders without changing accuracy',()=>{
 const p=initialProfile()
 p.attempts={a:entry(1),b:entry(2,{sense:shore.ko}),c:entry(3)}
 const progress=buildProgress(p.attempts)
 expect(automaticMastery(bank,progress)).toBe(3)
 expect(automaticMastery(shore,progress)).toBe(2)
 const report=(current:Profile)=>statsFor(current,progress,new Map([[bank.id,bank]]),time(5),4)
 const completed=setManual(p,bank,4)
 expect(report(p).mastery).toBe(0)
 expect(report(completed)).toMatchObject({mastery:50,mastered:1,summary:report(p).summary})
 expect(completed.attempts).toBe(p.attempts)
 const saved=editMeta(completed,bank.id,{saved:true,sense:shore.ko})
 expect(masteryState(bank,saved.meta,progress)).toBe(4)
 expect(masteryState(shore,saved.meta,progress)).toBe(2)
 expect(folderCounts([shore],saved.meta,progress.states,progress.history).total.complete).toBe(0)
 expect(folderCounts([bank],saved.meta,progress.states,progress.history).total.complete).toBe(1)
 const reverted=setManual(saved,bank,null)
 expect(masteryState(bank,reverted.meta,progress)).toBe(3)
 expect(report(reverted).mastery).toBe(0)
})

it('FB003 preserves separate manual states through bookmarks, concurrent device changes, backups and sync',()=>{
 const p=initialProfile()
 const local=setManual(p,bank,4),remote=setManual(p,shore,4)
 const both=mergeProfiles(local,remote,p)
 const synced=applyPatch(p,changes(p,both))
 const restored=verify(JSON.parse(JSON.stringify(synced)))
 expect(manuallyCompleted(restored.meta,bank)).toBe(true)
 expect(manuallyCompleted(restored.meta,shore)).toBe(true)
 const reset=mergeProfiles(setManual(restored,bank,null),setManual(restored,shore,2),restored)
 expect(manualFor(reset.meta[bank.id],bank)).toBeNull()
 expect(manualFor(reset.meta[bank.id],shore)).toBe(2)
 const old={...emptyMeta(),manual:4,sense:shore.ko}
 expect(manualFor(old,bank)).toBeNull()
 expect(manualFor(old,shore)).toBe(4)
 const migrated={...old,...manualChange(old,bank,3),sense:bank.ko}
 expect(manualFor(migrated,bank)).toBe(3)
 expect(manualFor(migrated,shore)).toBe(4)
})

it('FB003 skips the completed meaning in fresh and due questions, allows manual practice and restores it on auto',()=>{
 const p=setManual(initialProfile(),bank,4)
 const progress=buildProgress({a:entry(1,{result:'wrong',rating:1})})
 const options={pool:[bank],progress,scope:initialConfig,meta:p.meta,grade:0,types:initialConfig.types,size:1,ratio:100,now:time(5)}
 expect(plan(options).rows[0].item.ko).toBe(shore.ko)
 expect(filterItems([bank],initialConfig,p.meta)[0].ko).toBe(shore.ko)
 const only={...options,scope:{...initialConfig,query:'은행',queryExact:true}}
 expect(plan(only).rows).toEqual([])
 expect(question(bank,'spelling',[bank]).sense).toBe(bank.ko)
 const back=setManual(p,bank,null)
 expect(plan({...only,meta:back.meta}).rows[0].item.ko).toBe(bank.ko)
})

it('FB003 keeps the submitted question, prunes queued duplicates and stops endless once all are complete',()=>{
 const queue=[bank,bank,shore].map(item=>question(item,'spelling',[bank]))
 const s=begin('자동 학습',queue,'endless',[],['spelling'],0)
 s.criteria={...initialConfig,size:0,types:['spelling'],grade:0}
 let p=setSession(initialProfile(),s)
 function answer(){
  const current=p.sessions[s.id]
  p=submit(edit(p,s.id,{draft:'bank'}),s.id,current.queue[current.cursor].id,bank)
  return p.sessions[s.id].submitted!
 }
 const a=answer()
 p=adjust(p,a,4)
 expect(manuallyCompleted(p.meta,bank)).toBe(false)
 p=verify(next(setManual(p,bank,4),s.id,a,[bank]))
 const more=p.sessions[s.id]
 expect(more.finished).toBe(0)
 expect(more.queue[0].id).toBe(queue[0].id)
 expect(more.queue.slice(1).every(q=>q.sense===shore.ko)).toBe(true)
 const b=answer()
 p=verify(next(setManual(p,shore,4),s.id,b,[bank]))
 expect(p.sessions[s.id].finished).toBeTruthy()
 expect(p.sessions[s.id].total).toBe(2)
 expect(summarize(Object.values(p.attempts))).toMatchObject({primary:2,correct:2})
})

const items=new Map([[bank.id,bank]])
const reconcile=(p:Profile)=>verify(reconcileLessons(p,[bank],items))
for(const mode of ['normal','endless'] as const){
 it('FB003 '+mode+' prunes every unanswered copy, short and final retries with the answer still on screen',()=>{
  const word=()=>question(bank,'spelling',[bank])
  const notSame=()=>question(shore,'meaning',[bank])
  const s=begin('학습',[word(),word(),{...word(),retry:1},notSame(),{...word(),retry:2}],mode,[bank.id],['spelling'])
  s.total=3
  const p=submit(edit(setSession(initialProfile(),s),s.id,{draft:'bank'}),s.id,s.queue[0].id,bank)
  const saved=reconcile(setManual(p,bank,4))
  expect(saved.attempts).toEqual(p.attempts)
  expect(saved.sessions[s.id]).toMatchObject({total:2,cursor:0,submitted:p.sessions[s.id].submitted,draft:'bank'})
  expect(saved.sessions[s.id].queue).toEqual([s.queue[0],s.queue[3]])
  const stored=applyPatch(p,changes(p,saved))
  expect(reconcileLessons(stored,[bank],items)).toBe(stored)
  const again=verify(next(stored,s.id,stored.sessions[s.id].submitted!,[bank]))
  expect(again.sessions[s.id].queue[1]).toEqual(s.queue[3])
  expect(again.sessions[s.id].queue.slice(1).some(q=>q.sense===bank.ko)).toBe(false)
  expect(again.sessions[s.id].submitted).toBeNull()
  expect(manuallyCompleted(setManual(again,bank,null).meta,bank)).toBe(false)
 })
 it('FB003 '+mode+' reconciles remote completion on an unsubmitted draft, with both merge orders',()=>{
  const queue=[bank,shore].map(item=>question(item,'spelling',[bank]))
  const s=begin('학습',queue,mode,[bank.id],['spelling'])
  const original=setSession(initialProfile(),s)
  const local=edit(original,s.id,{draft:'do not reuse',hints:['글자'],activeSeconds:12})
  const remote=setManual(original,bank,4)
  for(const joined of [mergeProfiles(local,remote,original),mergeProfiles(remote,local,original)]){
   const clean=reconcile(joined)
   expect(clean.sessions[s.id]).toMatchObject({total:1,cursor:0,queue:[queue[1]],draft:'',hints:[],activeSeconds:0})
   expect(clean.attempts).toEqual({})
   const stale=submit(joined,s.id,queue[0].id,bank)
   expect(stale.attempts).toEqual({})
   const done=reconcile(setManual(clean,shore,4))
   expect(done.sessions[s.id].finished).toBeTruthy()
   expect(done.attempts).toEqual({})
   expect(reconcileLessons(done,[bank],items)).toBe(done)
  }
 })
}

it('FB003 skips a marked wrong answer at the last round without hiding any other missed meaning',()=>{
 const queue=[bank,shore].map(item=>question(item,'spelling',[bank]))
 const s=begin('복습',queue)
 let p=setSession(initialProfile(),s)
 for(const q of queue){
  p=submit(edit(p,s.id,{draft:'wrong'}),s.id,q.id,bank)
  if(q===queue[0])p=next(p,s.id,p.sessions[s.id].submitted!,[bank])
 }
 const marked=setManual(p,bank,4)
 const again=verify(next(marked,s.id,p.sessions[s.id].submitted!,[bank]))
 expect(again.sessions[s.id].queue.slice(2)).toMatchObject([{sense:'강둑',retry:2}])
 const closed=reconcile(setManual(again,shore,4))
 expect(closed.sessions[s.id].finished).toBeTruthy()
 expect(closed.sessions[s.id].queue).toEqual(queue)
 expect(closed.attempts).toEqual(p.attempts)
 expect(summarize(Object.values(closed.attempts)).unresolved).toHaveLength(2)
})

it('FB003 keeps directly chosen completed questions and assessments but never repeats them automatically',()=>{
 const p=setManual(initialProfile(),bank,4)
 const ordinary=question(bank,'spelling',[bank])
 const direct=practiceQuestion(ordinary,bank,p.meta)
 const s=begin('집중 학습',[direct])
 const test=begin('진단',[question(bank,'spelling',[bank])],'test')
 const active=reconcile(setSession(setSession(p,s),test))
 expect(active.sessions[s.id].finished).toBe(0)
 expect(active.sessions[test.id]).toEqual(test)
 const wrong=submit(edit(active,s.id,{draft:'wrong'}),s.id,direct.id,bank)
 const result=verify(next(wrong,s.id,wrong.sessions[s.id].submitted!,[bank]))
 expect(result.sessions[s.id].queue).toHaveLength(1)
 expect(result.sessions[s.id].finished).toBeTruthy()
 expect(Object.values(result.attempts)).toHaveLength(1)
 const old=begin('집중 학습',[ordinary])
 const restored=reconcile(setSession(p,old))
 expect(restored.sessions[old.id].finished).toBe(0)
 expect(restored.sessions[old.id].queue[0].practiceCompleted).toBe(true)
})

it('FB003 a removed prompt can refill an unlimited queue once from other eligible meanings',()=>{
 const s=begin('무제한',[question(bank,'spelling',[bank])],'endless',[],['spelling'])
 s.criteria={...initialConfig,types:s.types,size:0}
 const active=reconcile(setManual(setSession(initialProfile(),s),bank,4))
 expect(active.sessions[s.id].queue).toMatchObject([{sense:shore.ko}])
 expect(active.sessions[s.id].finished).toBe(0)
 const closed=reconcile(setManual(active,shore,4))
 expect(closed.sessions[s.id].finished).toBeTruthy()
 expect(reconcileLessons(closed,[bank],items)).toBe(closed)
})
