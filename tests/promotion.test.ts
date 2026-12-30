import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {baseItems,loadLessons,loadLexicon} from '../src/content/bank'
import '../src/content/forms'
import {decodeLessons,decodeTextPack} from '../src/content/lessons'
import {levels,initialConfig,initialProfile,emptyMeta,skillOf,type Attempt,type Item,type Task,type Config,type Profile} from '../src/domain/model'
import {meetsTarget,promotionFor,rateText} from '../src/domain/promotion'
import {courseTypes,filterItems,plan,question,suggested,typesForLevel} from '../src/domain/plan'
import {pendingLesson} from '../src/domain/lessonQueue'
import {begin,edit,next,setSession,submit} from '../src/domain/session'
import {verify} from '../src/domain/backup'
import {manualChange} from '../src/domain/manualMastery'
import {buildProgress} from '../src/domain/progress'
import {materialState,unitKey,receipts,contentStamp} from '../src/domain/validation'
import {inSense} from '../src/domain/senses'

loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
const empty=buildProgress({})
const stages=levels.map((_,i)=>promotionFor(baseItems,empty,i+1))

it('counts each validated sense or sentence once across all eight levels',()=>{
 const counts=stages.map(stage=>stage.records.map(record=>record.units.size))
 const entries=baseItems.flatMap(item=>(item.senses??[item]).map(s=>inSense(item,s.ko)))
 expect(entries.length).toBe(receipts.size)
 expect(entries.filter(i=>materialState(i)!=='verified'||receipts.get(unitKey(i))?.stamp!==contentStamp(i))).toHaveLength(0)
 expect(counts[0]).toEqual([773,1511,2986,3095,1863,1011,326])
 expect(counts.flat().reduce((n,total)=>n+total,0)).toBe(44874)
 expect(stages[0].current.areas.map(s=>s.skill)).toEqual([0,1,2])
 expect(stages.map(s=>s.grade)).toEqual([0,0,0,0,1,1,1,1])
 for(const stage of stages){
  for(const record of stage.records){
   expect(record.areas.map(s=>s.minimum)).toEqual(record.areas.map(s=>Math.min(s.available,Math.max(20,Math.ceil(s.available*3/10)))))
   expect(record.areas.every(a=>a.available>0)).toBe(true)
   expect(record.passedAt).toBeUndefined()
  }
 }
})

const allWords=[...stages[0].current.units.values()]
const oldGrade=(i:Item)=>i.priorGrade===undefined?i.grade:i.priorGrade
const words=stages[0].records.flatMap(r=>[...r.units.values()]).filter(i=>oldGrade(i)===0)
const previousA1=stages[0].records.flatMap(r=>[...r.units.values()].filter(i=>oldGrade(i)===1))
const phrases=[...stages[1].current.units.values()]
const nextWords=[...stages[0].records[1].units.values()]
let seq=0
function mark(item:Item,type:Task,patch:Partial<Attempt>={}):Attempt{
 const n=++seq
 return {id:'a'+n,item:item.id,sense:item.ko,qid:'q'+n,type,session:'previous',time:n,updated:n,
   assessment:false,retry:0,rating:3,result:'correct',answer:item.en,hint:false,duration:1,...patch}
}
const missed={rating:1,result:'wrong'} as const
const tasks=suggested(1)
// v1.1.0 issued four-area sets. Preserve those authored histories verbatim.
const legacyTasks:Task[]=['choice','spelling','listen','speak']
const ledger=(entries:Attempt[])=>Object.fromEntries(entries.map(a=>[a.id,a]))
const practised=(entries:Attempt[])=>buildProgress(ledger(entries))
function round(errors=0,count=264){
 return words.slice(0,count).map((i,n)=>mark(i,legacyTasks[n%4],n<errors*4?missed:{}))
}
function choose(entries:Attempt[],changes:Partial<Config>={},meta:Profile['meta']={}){
 const config:Config={...initialConfig,grade:0,autoGrade:true,access:'verified',types:tasks,...changes}
 return plan({bank:baseItems,pool:filterItems(baseItems,config),types:config.types,scope:config,
   progress:practised(entries),meta,size:config.size,ratio:config.review,grade:config.grade,now:1e10})
}

it('FB-006 replays 264/264 with zero speech or poor speech, without lowering the listening requirement',()=>{
 const spoken=round().map((a,n)=>a.type==='speak'?{...a,type:n%8===3?'repeat' as const:'speak' as const,...missed}:a)
 const noVoice=words.map((i,n)=>mark(i,n<50?'listen':n%2?'choice':'spelling'))
 for(const entries of [noVoice,spoken]){
  const progress=practised(entries)
  const state=promotionFor(baseItems,progress,1)
  expect(state.records[0].priorSeen).toBe(264)
  expect(state.records[0].seen.size).toBe(251)
  expect(state.grade).toBe(1)
  expect(state.records[0].areas.map(a=>a.skill)).toEqual([0,1,2])
  expect(progress.all).toEqual(entries)
  expect(choose(entries,{grade:1}).rows.every(row=>skillOf[row.type]!==3)).toBe(true)
 }
 const low=noVoice.map((a,n)=>n<3?{...a,...missed}:a)
 const blocked=promotionFor(baseItems,practised(low),1)
 expect(blocked.grade).toBe(0)
 expect(blocked.current.areas.filter(a=>!meetsTarget(a)).map(a=>a.skill)).toContain(2)
 expect(blocked.current.areas[2].correct).toBe(47)
 expect(blocked.current.areas[2].latest.size).toBe(50)
 const help=choose(low,{focus:'boost'}).rows
 expect(help.slice(0,3).map(r=>r.type)).toEqual(Array(3).fill('listen'))
 expect(help.every(r=>skillOf[r.type]!==3)).toBe(true)
})

it('FB-006 lets the last unseen item complete the course without a microphone',()=>{
 const config:Config={...initialConfig,grade:0,access:'verified',types:tasks,focus:'remaining',size:1,remainingTotal:1}
 const entries=allWords.slice(0,-1).map((item,i)=>mark(item,tasks[i%3],{policy:'choice'}))
 const {p,id}=start(entries,config)
 expect(skillOf[p.sessions[id].queue[0].type]).not.toBe(3)
 const solved=verify(answerThenNext(p,id))
 expect(promotionFor(baseItems,buildProgress(solved.attempts),1)).toMatchObject({grade:0,canAdvance:true})
})

it('FB-006 handles stored recommended types and pending speech without editing past answers or explicit speech',()=>{
 const prefs={...initialConfig,grade:0,types:legacyTasks}
 expect(courseTypes(prefs)).toEqual(tasks)
 expect(courseTypes({...prefs,manualTypes:true})).toEqual(legacyTasks)
 expect(typesForLevel(prefs,2).types).toEqual(suggested(2))
 const queue=words.slice(0,3).map(i=>question(i,'speak',baseItems))
 const s=begin('이전 추천',queue,'endless',[],legacyTasks,0)
 s.criteria={...prefs,access:'verified',size:0,manualTypes:false}
 const p=submit(edit(setSession(initialProfile(),s),s.id,{draft:words[0].en}),s.id,queue[0].id,words[0])
 const state=pendingLesson(p.sessions[s.id],p,baseItems,Date.now())
 expect(state.queue[0]).toEqual(queue[0])
 expect(state.queue.slice(1).map(q=>[q.type,q.sense])).toEqual(queue.slice(1).map(q=>['spelling',q.sense]))
 expect(state.types).toEqual(tasks)
 expect(pendingLesson(state,p,baseItems,Date.now())).toBe(state)
 const more=verify(next(p,s.id,p.sessions[s.id].submitted!,baseItems))
 expect(more.sessions[s.id].queue.length).toBeGreaterThan(3)
 expect(more.sessions[s.id].queue.slice(1).every(q=>skillOf[q.type]!==3)).toBe(true)
 expect(more.attempts).toEqual(p.attempts)
 const direct={...s,criteria:{...s.criteria,manualTypes:true}}
 expect(pendingLesson(direct,p,baseItems,Date.now())).toBe(direct)
 const selected=choose([],{types:['speak','repeat'],manualTypes:true})
 expect(selected.rows.map(row=>row.type)).toEqual(Array(5).fill(['speak','repeat']).flat())
})

it('FB-006 never schedules a due or historical microphone prompt unless explicitly requested',()=>{
 const past=round().map(a=>a.type==='speak'?{...a,...missed}:a)
 // The basic ratio planner takes one card per headword, including
 // when the inventory happens to start with two senses of the same word.
 const ten=[...new Map(nextWords.map(i=>[i.id,i])).values()].slice(0,10)
 const missedHere=ten.map(i=>mark(i,'repeat',missed))
 for(const size of [0,10]){
  const auto=choose([...past,...missedHere],{grade:1,size,manualTypes:false,types:legacyTasks})
  expect(auto.previous).toBe(0)
  expect(auto.rows.length).toBe(10)
  expect(auto.rows.every(r=>skillOf[r.type]!==3)).toBe(true)
 }
 const manualRatio=plan({pool:ten,progress:practised(missedHere),meta:{},size:10,
  types:tasks,ratio:100,recommended:true,grade:1,now:1e10})
 expect(manualRatio.rows).toHaveLength(10)
 expect(manualRatio.rows.every(r=>skillOf[r.type]!==3)).toBe(true)
})

it('a chosen starting grade advances each level from its own history, independently of a C1 diagnosis',()=>{
 const first=practised(round())
 for(const assessed of [0,5]){
  const course=promotionFor(baseItems,first,1,assessed,0)
  expect(course).toMatchObject({selected:0,start:0,grade:1,manual:true,advanced:true,automaticGrade:assessed===0?1:5})
  expect(course.records[0].priorSeen).toBe(264)
  expect(course.records[0].seen.size).toBe(251)
  expect(course.current.seen.size).toBe(13)
  expect(promotionFor(baseItems,first,2,assessed,0).grade).toBe(0)
  expect(promotionFor(baseItems,first,1,assessed,null).grade).toBe(course.automaticGrade)
 }
 const a1=previousA1.map((item,i)=>mark(item,tasks[i%3]))
 const both=practised([...round(),...a1])
 expect(promotionFor(baseItems,both,1,5,0).grade).toBe(2)
 expect(promotionFor(baseItems,both,1,5,1).grade).toBe(2)
 expect(promotionFor(baseItems,both,1,5,null).grade).toBe(5)
 expect(promotionFor(baseItems,practised(a1),1,5,0).grade).toBe(0)
 expect(promotionFor(baseItems,practised(a1),1,5,1).grade).toBe(2)
 for(const level of [5,6,7,8]){
  const course=promotionFor(baseItems,both,level,5,0)
  expect(course).toMatchObject({start:1,selected:0,advanced:false,grade:1})
  expect(course.records[0].passedAt).toBeUndefined()
 }
})

it('requires all 264 senses and 95% separately in every required area, ignoring hints and duplicates',()=>{
 const trials=round(0,263)
 const last=words.at(-1)!
 const stillMissing=[...trials,mark(last,'speak',{retry:1}),mark(last,'speak',{assessment:true}),
   mark(last,'speak',{result:'self',selfOK:true}),mark(words[0],'listen'),mark(last,'speak',{qid:trials[0].qid})]
 const incomplete=promotionFor(baseItems,practised(stillMissing),1).current
 expect(incomplete.priorSeen).toBe(263)
 expect(incomplete.seen.size).toBe(251)
 expect(incomplete.areas.every(a=>a.latest.size>=20&&a.correct===a.latest.size)).toBe(true)
 expect(incomplete.areas.some(a=>!meetsTarget(a))).toBe(true)
 expect(incomplete.passedAt).toBeUndefined()
 const all=round()
 for(let i=0;i<4;i++)all[i*4+2].hint=true
 const state=promotionFor(baseItems,practised(all),1)
 expect(state.grade).toBe(0)
 expect(state.current.areas.map(a=>a.correct)).toEqual([63,63,59])
 expect(rateText(62,66)).toBe('93.9%')
 expect(rateText(8999,10000)).toBe('89.9%')
 expect(rateText(9499,10000)).toBe('95%')
 expect(rateText(261,264)).toBe('98.9%')
 expect(choose(all,{focus:'boost'}).rows.slice(0,4).map(r=>r.type)).toEqual(Array(4).fill('listen'))
 const improved=promotionFor(baseItems,practised([...all,mark(words[2],'listen')]),1)
 expect(improved.grade).toBe(1)
 expect(improved.records[0].areas[2].correct).toBe(60)
})

it('a later independent answer replaces the score, not the error history or an earned grade',()=>{
 const entries=round(3)
 const scores=practised(entries)
 const wordsOnly=promotionFor(baseItems,scores,1)
 expect(wordsOnly.records[0].areas.map(a=>[a.correct,a.latest.size])).toEqual(Array(3).fill([60,63]))
 expect(wordsOnly.grade).toBe(1)
 expect(promotionFor(baseItems,scores,2).grade).toBe(0)
 expect(promotionFor(baseItems,scores,3).grade).toBe(0)
 const next=[...entries,mark(words[0],'choice'),mark(words[12],'choice',missed),mark(words[16],'choice',missed)]
 for(const item of phrases){
  for(const type of ['choice','spelling','listen','speak','order'] as const)next.push(mark(item,type))
 }
 const both=practised(next)
 const paid=promotionFor(baseItems,both,1)
 expect(paid.grade).toBe(1)
 expect(paid.records[0].areas[0].correct).toBe(59)
 expect(paid.records[0].errors.get(unitKey(words[0]))?.get(0)?.result).toBe('wrong')
 expect(promotionFor(baseItems,both,2).grade).toBe(1)
 expect(promotionFor(baseItems,both,3).grade).toBe(0)
})

it('requires 20 distinct evaluations per available area and stops at the final grade',()=>{
 const completed=round(0,264).map(a=>({...a,type:'spelling' as const}))
 const state=promotionFor(baseItems,practised(completed),1)
 expect(state.grade).toBe(0)
 expect(state.current.areas.map(s=>s.latest.size)).toEqual([0,251,0])
 const fewer=stages[1].records[6]
 const attempts:Attempt[]=[]
 for(const item of fewer.units.values())for(const type of ['choice','spelling','listen','speak','order'] as const)attempts.push(mark(item,type))
 const final=promotionFor(baseItems,practised(attempts),2,6)
 expect(final.grade).toBe(6)
 expect(final.current.passedAt).toBeTruthy()
 expect(fewer.areas.every(a=>a.minimum===a.available&&a.minimum<=20)).toBe(true)
})

it('keeps 60:20:20, rotates old errors even after correction, and gives spare seats to new items',()=>{
 const old=round(3)
 const current=nextWords.slice(0,20).map(i=>mark(i,'choice'))
 for(const size of [5,10,20]){
  const result=choose([...old,...current],{grade:1,size})
  expect([result.fresh,result.reviews,result.previous]).toEqual([size*.6,size*.4,size*.2])
  expect(result.rows.filter(r=>r.item.grade===0)).toHaveLength(size/5)
  expect(new Set(result.rows.map(r=>unitKey(r.item))).size).toBe(size)
  const starter=choose(old.slice(0,20),{size})
  expect([starter.fresh,starter.reviews,starter.previous]).toEqual([size*.8,size*.2,0])
 }
 const initial=choose([...old,...current],{grade:1})
 const seenAgain=initial.rows.filter(r=>r.item.grade===0).map(r=>mark(r.item,r.type))
 const rotated=choose([...old,...current,...seenAgain],{grade:1})
 expect(rotated.rows.every(r=>!seenAgain.some(a=>a.item===r.item.id&&a.sense===r.item.ko))).toBe(true)
 const earned=round(0)
 earned[5]={...earned[5],...missed}
 const corrected=[...earned,mark(words[5],'spelling'),...current]
 expect(choose(corrected,{grade:1}).rows.find(r=>r.item.grade===0)).toMatchObject({item:words[5],type:'spelling'})
 expect(choose(corrected,{grade:1,autoGrade:false}).previous).toBe(0)
 expect(choose(corrected,{grade:1,types:['listen']}).previous).toBe(0)
 const meta={[words[5].id]:{...emptyMeta(),...manualChange(undefined,words[5],4)}}
 expect(choose(corrected,{grade:1},meta).previous).toBe(0)
})

it('the last unattempted meaning survives another meaning of hot being due or manually completed',()=>{
 const hot=words.find(i=>i.en==='hot'&&i.ko==='뜨거운')!
 const warm=words.find(i=>i.en==='hot'&&i.ko==='더운')!
 const remaining=allWords.filter(i=>unitKey(i)!==unitKey(warm)).map((i,n)=>mark(i,tasks[n%tasks.length],{policy:'choice'}))
 remaining.push(mark(hot,'spelling',missed))
 const meta={[hot.id]:{...emptyMeta(),...manualChange(undefined,hot,4)}}
 for(const data of [{},meta]){
  const set=choose(remaining,{},data)
  expect(set.fresh).toBe(1)
  expect(set.rows.filter(r=>unitKey(r.item)===unitKey(warm))).toHaveLength(1)
  expect(choose(remaining,{focus:'remaining'},data).rows.map(r=>unitKey(r.item))).toEqual([unitKey(warm)])
 }
 const overridden={[warm.id]:{...emptyMeta(),...manualChange(undefined,warm,4)}}
 expect(choose(remaining,{},overridden).fresh).toBe(0)
 expect(choose(remaining,{focus:'remaining'},overridden).fresh).toBe(1)
 expect(promotionFor(baseItems,practised(remaining),1).current.seen.size).toBe(allWords.length-1)
})

it('a sequence of five-question batches reaches every sense and balances actual answers',()=>{
 const entries:Attempt[]=[]
 for(let n=0;n<Math.ceil(allWords.length/4)+5;n++){
  const count=new Set(entries.map(a=>a.item+'|'+a.sense)).size
  if(count===allWords.length)break
  const set=choose(entries,{size:5})
  expect(set.fresh).toBeGreaterThanOrEqual(Math.min(4,allWords.length-count))
  expect(new Set(set.rows.map(r=>unitKey(r.item))).size).toBe(set.rows.length)
  for(const {item,type} of set.rows)entries.push(mark(item,type,{policy:'choice'}))
 }
 const completed=promotionFor(baseItems,practised(entries),1)
 expect(completed.records[0].seen.size).toBe(allWords.length)
 const counts=completed.records[0].areas.map(a=>a.latest.size)
 expect(Math.max(...counts)-Math.min(...counts)).toBeLessThanOrEqual(1)
 expect(completed).toMatchObject({grade:0,canAdvance:true})
},30000)


function start(entries:Attempt[],config:Config,meta:Profile['meta']={}){
 const lesson=choose(entries,config,meta)
 const queue=lesson.rows.map(({item,type})=>question(item,type,baseItems,0,undefined,undefined,'verified'))
 const s=begin('course',queue,config.size?'normal':'endless',[],config.types,config.grade??0)
 s.criteria=config
 const p=initialProfile()
 p.meta=meta
 p.attempts=ledger(entries)
 if(entries.length){
  const old=begin('before',entries.map(a=>({...question([...allWords,...nextWords].find(i=>a.item===i.id&&a.sense===i.ko)!,a.type,baseItems),id:a.qid,edition:a.edition})))
  p.sessions.previous={...old,id:'previous',finished:1}
 }
 return {p:setSession(p,s),id:s.id}
}
function answerThenNext(profile:Profile,id:string,wrong=false){
 const s=profile.sessions[id],q=s.queue[s.cursor]
 const item=inSense(baseItems.find(i=>i.id===q.item)!,q.sense)
 const text=skillOf[q.type]===0||q.type==='listen'?item.ko:item.en
 const p=submit(edit(profile,id,{draft:text}),id,q.id,item,wrong,Date.now(),baseItems)
 return next(p,id,p.sessions[id].submitted!,baseItems)
}

it('rotates a single verified sense across selected task types in a restricted endless course',()=>{
 const config:Config={...initialConfig,access:'verified',grade:3,query:'강기슭',topic:'자연',size:0}
 const {id,p}=start([],config)
 let state=p
 for(const type of ['choice','spelling','meaning','choice']){
  const s=state.sessions[id]
  expect(s.queue[s.cursor].type).toBe(type)
  state=answerThenNext(state,id)
 }
})

it('remaining-only supports resume, never injects retries, and evaluates the last answer before leaving',()=>{
 const entries=allWords.slice(0,-3).map((i,n)=>mark(i,tasks[n%3],{policy:'choice'}))
 const config:Config={...initialConfig,grade:0,access:'verified',types:tasks,size:3,focus:'remaining',remainingTotal:3}
 const {id,p}=start(entries,config)
 const first=verify(answerThenNext(p,id,true))
 expect(first.sessions[id].queue).toHaveLength(3)
 expect(first.sessions[id].cursor).toBe(1)
 const pending=choose(Object.values(first.attempts),config)
 expect(pending.rows).toHaveLength(2)
 expect(new Set(pending.rows.map(r=>unitKey(r.item)))).toEqual(new Set(first.sessions[id].queue.slice(1).map(q=>q.item+'|'+q.sense)))
 const end=verify(answerThenNext(answerThenNext(first,id),id))
 expect(end.sessions[id].queue.map(q=>q.retry)).toEqual([0,0,0])
 expect(end.sessions[id].finished).toBeGreaterThan(0)
 const result=promotionFor(baseItems,buildProgress(end.attempts),1)
 expect(result).toMatchObject({grade:0,canAdvance:true})
 expect(result.records[0].errors.size).toBe(1)
})
it('issues only one page at a time, with no repeat when crossing page boundaries',()=>{
 const entries=allWords.slice(0,-23).map((i,n)=>mark(i,tasks[n%3],{policy:'choice'}))
 const config:Config={...initialConfig,grade:0,access:'verified',types:tasks,size:20,focus:'remaining',remainingTotal:23}
 const {id,p}=start(entries,config)
 expect(p.sessions[id].queue).toHaveLength(20)
 let state=p
 for(let n=0;n<23;n++)state=answerThenNext(state,id,n%3===0)
 const set=verify(state).sessions[id]
 expect(set.finished).toBeGreaterThan(0)
 expect(set.total).toBe(23)
 expect(new Set(set.queue.map(q=>q.item+'|'+q.sense)).size).toBe(23)
 expect(set.queue.some(q=>q.retry)).toBe(false)
})
it('an older manual endless set refills from the promoted grade without changing other levels',()=>{
 const config:Config={...initialConfig,grade:0,autoGrade:false,access:'verified',types:tasks,size:0}
 const {id,p}=start(round(),config)
 p.prefs.config=config
 p.prefs.assessed=5
 let state=p
 for(let n=0;n<10&&state.sessions[id].total===10;n++)state=answerThenNext(state,id)
 const synced=verify(state)
 const session=synced.sessions[id]
 const course=promotionFor(baseItems,buildProgress(synced.attempts),1,5,0)
 expect(session.criteria).toMatchObject({grade:1,autoGrade:true})
 const more=session.queue.slice(10)
 expect(more).toHaveLength(10)
 expect(more.filter(q=>course.current.units.has(course.keyFor(q)!))).toHaveLength(8)
 expect(more.filter(q=>course.records[0].units.has(course.keyFor(q)!))).toHaveLength(2)
 expect(more.every(q=>q.bridge&&skillOf[q.type]!==3)).toBe(true)
 expect(synced.prefs.config.grade).toBe(0)
 expect(synced.prefs.assessed).toBe(5)
})

it('keeps an endless refill at 6/2/2 even when a failed earlier question triggers an extra retry',()=>{
 const entries=round(3).concat(nextWords.slice(0,20).map(item=>mark(item,'choice')))
 const config:Config={...initialConfig,grade:1,autoGrade:true,access:'verified',types:tasks,size:0}
 const {id,p}=start(entries,config)
 p.prefs.config=config // A direct A1 start uses the ordinary mix.
 let state=p
 for(let n=0;n<10&&state.sessions[id].total===10;n++)state=answerThenNext(state,id,n===0)
 const s=verify(state).sessions[id]
 expect(s.total).toBe(20)
 expect(s.queue.filter(q=>q.retry)).toHaveLength(1)
 const prior=s.queue.filter(q=>!q.retry).slice(0,10)
 const refill=s.queue.filter(q=>!q.retry).slice(10)
 const stage=promotionFor(baseItems,buildProgress(state.attempts),1)
 const keys=refill.map(q=>stage.keyFor(q)!)
 expect(new Set(keys).size).toBe(10)
 expect(keys.filter(k=>stage.records[0].units.has(k))).toHaveLength(2)
 expect(keys.filter(k=>stage.current.seen.has(k))).toHaveLength(2)
 expect(prior.filter(q=>!Object.values(state.attempts).some(a=>a.qid===q.id)).some(q=>keys.includes(stage.keyFor(q)!))).toBe(false)
})


it('can deal every verified meaning and sentence exactly once across all 56 stage/grade cells',()=>{
 let total=0
 for(const course of stages){
  for(const grade of course.records){
   const config:Config={...initialConfig,level:course.level,grade:grade.grade,types:suggested(course.level),access:'verified',focus:'remaining'}
   const result=choose([], {...config,size:grade.units.size||10})
   const key=course.level+' · '+grade.grade
   expect(result.rows.length,key).toBe(grade.units.size)
   const unique=new Set(result.rows.map(row=>unitKey(row.item)))
   expect(unique.size,key).toBe(grade.units.size)
   expect(result.rows.every(row=>skillOf[row.type]!==3),key).toBe(true)
   expect(grade.areas.every(area=>area.skill!==3),key).toBe(true)
   const issued=new Set<number>()
   for(const row of result.rows){
    const skill=skillOf[row.type]
    if(issued.has(skill))continue
    expect(question(row.item,row.type,baseItems,0,undefined,undefined,'verified').item).toBe(row.item.id)
    issued.add(skill)
   }
   expect([...issued].sort(),key).toEqual(grade.areas.map(area=>area.skill))
   total+=unique.size
  }
 }
 expect(total).toBe(44874)
},30000)
