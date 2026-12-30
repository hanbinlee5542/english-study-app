import {it,expect,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {baseItems as bank,loadLessons,loadLexicon} from '../src/content/bank'
import '../src/content/forms'
import {decodeLessons,decodeTextPack} from '../src/content/lessons'
import {initialConfig,initialProfile,emptyMeta,skillOf,type Attempt,type Item,type Profile,type Config,type Task} from '../src/domain/model'
import {buildProgress} from '../src/domain/progress'
import {areaMinimum,coverageMinimum,rateText,meetsTarget,promotionFor,decidePromotion} from '../src/domain/promotion'
import {bridgeBand,easyA1} from '../src/domain/bridgePlan'
import {plan,filterItems,suggested} from '../src/domain/plan'
import {manualChange} from '../src/domain/manualMastery'
import {unitKey} from '../src/domain/validation'
import {mergeProfiles,mergeBackup,changes,applyPatch} from '../src/storage/merge'
import {verify} from '../src/domain/backup'
import {begin} from '../src/domain/start'

loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
const stages=promotionFor(bank,buildProgress({}),1).records
const items=stages.map(r=>[...r.units.values()])
const tasks=suggested(1)
const view=(p:Profile)=>buildProgress(p.attempts,p.prefs.decisions)
const status=(p:Profile)=>promotionFor(bank,view(p),1,p.prefs.assessed,p.prefs.config.grade)
let time=1500000000000
function add(p:Profile,item:Item,type:Task,patch:Partial<Attempt>={}){
 const n=++time
 const a:Attempt={id:'r'+n,qid:'q'+n,session:'previous',type,item:item.id,sense:item.ko,time:n,updated:n,
  result:'correct',answer:item.en,rating:3,assessment:false,hint:false,duration:1,retry:0,policy:'choice',...patch}
 p.attempts[a.id]=a
 return a
}
function answer(p:Profile,g:number,count=items[g].length){
 for(let i=0;i<count;i++)add(p,items[g][i],tasks[i%3])
}
function qualify(p:Profile,g:number){
 const eligible=stages[g]
 const n=eligible.required
 answer(p,g,n)
 for(let i=n;i<3*areaMinimum(eligible.units.size);i++)add(p,items[g][(i+1)%n],tasks[i%3])
}
function decide(p:Profile,advance=true){
 return decidePromotion(p,bank,status(p),advance?'advance':'stay',++time)
}
function recommend(p:Profile,patch:Partial<Config>={}){
 const course=status(p)
 const cfg:Config={...initialConfig,access:'verified',grade:course.grade,origin:course.start,autoGrade:true,types:tasks,...patch}
 return plan({bank,pool:filterItems(bank,cfg,cfg.focus?undefined:p.meta),scope:cfg,types:cfg.types,progress:view(p),
  size:cfg.size,grade:cfg.grade,ratio:-1,meta:p.meta})
}
const failure={rating:1,result:'wrong'} as const
function history(p:Profile){
 const queue=Object.values(p.attempts).map(a=>({id:a.qid,item:a.item,sense:a.sense,
  type:'meaning' as const,words:[],choices:[],gap:0,retry:a.retry}))
 // A valid session can retain attempts off the current branch.
 p.sessions.previous={...begin('prior',[{...queue[0],id:'other'}]),id:'previous',finished:time}
 return verify(p)
}

it('uses exact cutoffs for populations, per-area evaluations and display',()=>{
 expect(stages.map(r=>[r.units.size,r.required,r.areas[0].minimum])).toEqual([
  [773,773,232],[1511,1511,454],[2986,2688,896],[3095,2786,929],
  [1863,1677,559],[1011,910,304],[326,326,98],
 ])
 expect(stages.map(r=>r.priorTotal)).toEqual([264,1079,2571,3001,1844,1008,343])
 expect([0,12,20,23,67,1000,1500,3000,3001,1844,1008,343].map(areaMinimum))
  .toEqual([0,12,20,20,21,300,450,900,901,554,303,103])
 expect([1000,1500,3000,3001,1844,1008,343].map((n,g)=>coverageMinimum(g,n)))
  .toEqual([1000,1500,2700,2701,1660,908,343])
 expect(rateText(8999,10000)).toBe('89.9%')
 expect(rateText(90,100)).toBe('90%')
 const area={skill:0,available:1000,minimum:300,correct:270,latest:new Map(Array.from({length:300},(_,i)=>[String(i),{} as Attempt]))}
 expect(meetsTarget(area)).toBe(true)
 expect(meetsTarget({...area,correct:269})).toBe(false)
 area.latest.set('301',{} as Attempt)
 expect(meetsTarget(area)).toBe(false)
})

it('requires every Pre-A1 sense, no voice, and an explicit decision even with a perfect score',()=>{
 let p=initialProfile()
 p.prefs.config.grade=0
 p.prefs.assessed=5
 answer(p,0,items[0].length-1)
 expect(status(p)).toMatchObject({grade:0,canAdvance:false})
 expect(decide(p)).toBe(p)
 const last=items[0].at(-1)!
 add(p,last,'repeat',failure)
 expect(status(p)).toMatchObject({grade:0,canAdvance:true})
 p=decide(p,false)
 expect(status(p)).toMatchObject({grade:0,canAdvance:true,deferred:true})
 const target=status(p)
 const listening=target.current.areas.find(a=>a.skill===2)!
 const missed=[...listening.latest.keys()].slice(0,Math.floor(listening.latest.size/10)+1)
 for(const key of missed)add(p,listeningItem(key),'listen',failure)
 function listeningItem(key:string){return target.current.units.get(key)!}
 expect(status(p).canAdvance).toBe(false)
 expect(decidePromotion(p,bank,target,'advance')).toBe(p)
 add(p,listeningItem(missed[0]),'listen',{retry:1})
 expect(status(p).canAdvance).toBe(false)
 add(p,listeningItem(missed[0]),'listen')
 expect(status(p)).toMatchObject({deferred:true,canAdvance:true})
 p=decide(p)
 expect(status(p)).toMatchObject({grade:1,canAdvance:false,automaticGrade:5,bridge:0})
 expect(decidePromotion(p,bank,target,'advance')).toBe(p)
 expect(promotionFor(bank,view(p),2,5,0).grade).toBe(0)
 add(p,listeningItem(missed[0]),'listen',failure)
 expect(status(p).grade).toBe(1)
})

it('counts distinct evaluations across the same senses without crediting retries, hints or diagnostics',()=>{
 const p=initialProfile(), n=areaMinimum(items[0].length)
 for(const item of items[0])add(p,item,'meaning')
 for(const [i,item] of items[0].slice(0,n).entries()){
  add(p,item,'spelling',{hint:i<Math.floor(n/10)})
  if(i<n-1)add(p,item,'listen')
 }
 const last=items[0][n-1]
 add(p,last,'listen',{retry:1})
 add(p,last,'listen',{assessment:true})
 expect(status(p).canAdvance).toBe(false)
 add(p,last,'listen')
 expect(status(p).canAdvance).toBe(true)
 add(p,last,'spelling',{hint:true})
 expect(status(p).canAdvance).toBe(false)
})

it('holds the A2 remainder at acceptance, not at eligibility, with a one-attempt discharge and no grade leakage',()=>{
 let p=initialProfile()
 p.prefs.config.grade=2
 qualify(p,2)
 expect(status(p).canAdvance).toBe(true)
 const threshold=stages[2].required
 add(p,items[2][threshold],'choice',failure)
 p=decide(p)
 const left=items[2].slice(threshold+1)
 expect(status(p)).toMatchObject({grade:3,due:left.length})
 const prev=items[2][threshold]
 const mixed=recommend(p)
 expect(mixed.rows.some(r=>r.item===prev)).toBe(true)
 expect(mixed.rows.filter(r=>left.includes(r.item))).toHaveLength(1)
 expect(mixed.rows.every(r=>!['speak','repeat'].includes(r.type))).toBe(true)
 const keep=left.at(-1)!
 p.meta[keep.id]={...emptyMeta(),...manualChange(undefined,keep,4)}
 for(const i of left.slice(0,-1))add(p,i,'spelling')
 add(p,keep,'meaning',{assessment:true})
 add(p,keep,'choice',{retry:1})
 qualify(p,3)
 expect(status(p)).toMatchObject({grade:3,due:1,canAdvance:false})
 expect(decide(p)).toBe(p)
 expect(recommend(p).rows.every(r=>r.item!==keep)).toBe(true)
 const manual=recommend(p,{focus:'carry',grade:2,autoGrade:false})
 expect(manual.rows.map(r=>unitKey(r.item))).toEqual([unitKey(keep)])
 p.prefs.config.grade=4
 expect(status(p).due).toBe(1)
 p.prefs.config.grade=2
 const covered=status(p).current.seen.size
 add(p,keep,'choice',failure)
 expect(status(p)).toMatchObject({grade:3,due:0,canAdvance:true})
 expect(status(p).current.seen.size).toBe(covered)
 expect(status(decide(p))).toMatchObject({grade:4})
},30000)

it('keeps an A2 carry playable once when its precise meaning moves to Pre-A1',()=>{
 const moved=items[0].find(i=>i.en==='bug'&&i.ko==='벌레')!
 expect(moved).toBeDefined()
 const key=unitKey(moved)
 const p=initialProfile()
 p.prefs.config.grade=2
 const anchor=add(p,items[2][0],'choice')
 p.prefs.decisions=[{level:1,start:2,grade:2,at:++time,anchor:anchor.id,choice:'advance',carry:[key]}]
 const focus={focus:'carry',grade:2,autoGrade:false} as const
 const saved=verify(history(p))
 expect(status(saved)).toMatchObject({grade:3,due:1})
 expect(recommend(saved,focus).rows.map(row=>unitKey(row.item))).toEqual([key])
 expect(recommend(saved).rows.filter(row=>unitKey(row.item)===key)).toHaveLength(1)
 expect(recommend(saved,{...focus,query:'extra'}).rows).toHaveLength(0)
 saved.meta[moved.id]={...emptyMeta(),...manualChange(undefined,moved,4)}
 expect(recommend(saved).rows.some(row=>unitKey(row.item)===key)).toBe(false)
 expect(recommend(saved,focus).rows.map(row=>unitKey(row.item))).toEqual([key])
 add(saved,moved,'spelling',failure)
 const result=status(applyPatch(p,changes(p,history(saved))))
 expect(result).toMatchObject({grade:3,due:0})
 expect(result.records.map(r=>r.seen.has(key))).toEqual([true,false,false,false,false,false,false])
})

it('finishes C2 only after discharging the C1 balance, never invents lower demands at a direct start',()=>{
 let p=initialProfile()
 p.prefs.config.grade=5
 expect(status(p).due).toBe(0)
 answer(p,5,items[5].length-1)
 p=decide(p)
 answer(p,6)
 expect(status(p)).toMatchObject({grade:6,complete:false,due:1,canAdvance:false})
 add(p,items[5].at(-1)!,'choice',failure)
 expect(status(p)).toMatchObject({grade:6,complete:true,due:0,canAdvance:false})
})

it('persists 20/49/31 over varied lesson lengths, falls back safely, and stops at 100',()=>{
 let p=initialProfile()
 answer(p,0)
 p=decide(p)
 const all:string[]=[]
 for(const size of [5,5,20,10,20,20,15,10]){
  const before=all.length
  const set=recommend(p,{size})
  expect(set.rows).toHaveLength(size)
  for(const r of set.rows){
   if(!r.bridge){expect(all.length).toBe(100);continue}
   const b=r.item.grade===0?'previous':easyA1(r.item)?'easy':'regular'
   expect(b).toBe(bridgeBand(all.length))
   all.push(b)
   add(p,r.item,r.type,{policy:'bridge'})
  }
  add(p,items[1][0],'choice',{retry:1,policy:'bridge'})
  if(before===10)p=history(p)
  expect(status(p).bridge).toBe(all.length)
 }
 expect(['previous','easy','regular'].map(b=>all.filter(x=>x===b).length)).toEqual([20,49,31])
 expect(recommend(p).rows.some(r=>r.bridge)).toBe(false)
 const direct=initialProfile()
 direct.prefs.config.grade=1
 expect(recommend(direct).rows.every(r=>!r.bridge&&r.item.grade===1)).toBe(true)
 expect(recommend(p,{focus:'remaining'}).rows.every(r=>!r.bridge&&r.item.grade===1)).toBe(true)
})
it('merges a concurrent deferral and acceptance, preserves an unrelated setting and survives patch and backup transport',()=>{
 let base=initialProfile()
 answer(base,0)
 base=history(base)
 const accept=decide(base), later=decide(base,false)
 later.prefs.name='tester'
 const a=mergeProfiles(accept,later,base), b=mergeProfiles(later,accept,base)
 expect(a.prefs.decisions).toEqual(b.prefs.decisions)
 expect(a.prefs.name).toBe('tester')
 for(const p of [a,b,verify(a),mergeBackup(later,accept),applyPatch(later,changes(later,a))]){
  expect(status(p)).toMatchObject({grade:1,bridge:0})
  expect(p.prefs.decisions).toHaveLength(1)
 }
})

it('keeps every existing promotion and refuses to manufacture a new one on an enlarged course',()=>{
 const legacy=initialProfile()
 legacy.prefs.config.grade=0
 const previous=items.flat().filter(i=>i.priorGrade!==null)
 for(let grade=0;grade<6;grade++){
  const before=previous.filter(i=>(i.priorGrade??i.grade)===grade)
  for(const [n,item] of before.entries())add(legacy,item,tasks[n%3],{policy:undefined})
  const state=status(legacy)
  expect(state.grade).toBe(grade+1)
  expect(state.records[grade].priorSeen).toBe(stages[grade].priorTotal)
 }
 const saved=history(legacy)
 expect(status(saved).grade).toBe(6)
 expect(saved.prefs.decisions).toBeUndefined()
 expect(status(saved).complete).toBe(false)
 const newcomer=initialProfile()
 for(const item of items.flat().filter(i=>(i.priorGrade===undefined?i.grade:i.priorGrade)===0))add(newcomer,item,tasks[Object.keys(newcomer.attempts).length%3])
 expect(status(newcomer)).toMatchObject({grade:0,canAdvance:false})
},30000)

it('uses the last two new A2 long passages when the area minimum exceeds the 90% threshold',()=>{
 let p=initialProfile()
 const level=8,grade=2
 p.prefs.config.grade=grade
 const current=()=>promotionFor(bank,view(p),level,null,grade)
 const record=current().current
 const rows=[...record.units.values()]
 const types=suggested(level)
 const config:Config={...initialConfig,level,grade,access:'verified',focus:'boost',types}
 expect(rows).toHaveLength(20)
 for(const item of rows.slice(0,18))for(const type of ['choice','listen','write'] as const)add(p,item,type)
 expect(current().current.seen.size).toBe(record.required)
 expect(current().canAdvance).toBe(false)
 const extra=new Set(rows.slice(18).map(unitKey))
 for(let n=0;n<3;n++){
  const result=plan({bank,pool:filterItems(bank,config),scope:config,progress:view(p),meta:p.meta,types,
   size:10,grade,ratio:-1})
  expect(result.rows.map(row=>unitKey(row.item)).sort()).toEqual([...extra].sort())
  expect(result.fresh).toBe(n===0?2:0)
  for(const row of result.rows){
   const part=current().current.areas.find(a=>a.skill===skillOf[row.type])!
   expect(part.latest.has(unitKey(row.item))).toBe(false)
   add(p,row.item,row.type)
  }
  expect(current().canAdvance).toBe(n===2)
 }
 p=decidePromotion(p,bank,current(),'advance',++time)
 expect(current()).toMatchObject({grade:3,due:0})
})

it('offers a choice at every populated step only when the distinct area minima are met',()=>{
 const tally={stages:0,completions:0,starts:0}
 for(let level=1;level<=8;level++){
  const empty=promotionFor(bank,buildProgress({}),level)
  for(const r of empty.records){
   if(!r.units.size)continue
   let p=initialProfile()
   const inspect=()=>promotionFor(bank,view(p),level,null,r.grade)
   p.prefs.config.grade=r.grade
   const population=[...r.units.values()]
   const types=suggested(level)
   const count=Math.max(r.required,...r.areas.map(a=>a.minimum))
   // Fill just enough unique cells, covering a skill in a later pass if necessary.
   const quota=Math.max(count,r.areas.reduce((sum,a)=>sum+a.minimum,0))
   const cells=r.areas.map(a=>types.find(t=>skillOf[t]===a.skill)!)
   expect(cells.every(t=>t&&skillOf[t]!==3)).toBe(true)
   const nextByArea=cells.map(()=>0)
   for(let i=0;i<quota;i++){
    const index=i%cells.length
    const pos=((nextByArea[index]++)+Math.floor(index*count/cells.length))%count
    add(p,population[pos],cells[index])
   }
   // Rounding the rotations can leave an edge at one boundary.
   const touched=inspect().current.seen
   for(const x of population.slice(0,count))if(!touched.has(unitKey(x)))add(p,x,cells[0])
   const eligible=inspect()
   expect(eligible.current.seen.size,level+'/'+r.grade).toBe(count)
   expect(eligible.current.areas.every(meetsTarget),level+'/'+r.grade+' '+eligible.current.areas.map(a=>a.latest.size+'/'+a.minimum)).toBe(true)
   expect(eligible.grade).toBe(r.grade)
   if(r.grade===6){
    expect(eligible.complete).toBe(true)
    expect(eligible.canAdvance).toBe(false)
    tally.completions++
   }else{
    expect(eligible.canAdvance).toBe(true)
    p=decidePromotion(p,bank,eligible,'advance',++time)
    const advanced=inspect()
    expect(advanced.grade).toBe(r.grade+1)
    expect(advanced.due).toBe(population.length-count)
    // Round-trip the actual remaining word, phrase and sentence IDs at
    // every boundary, including empty balances and multi-byte glosses.
    const record=initialProfile()
    record.prefs.decisions=p.prefs.decisions
    const patch=changes(initialProfile(),record)
    const restored=applyPatch(initialProfile(),JSON.parse(JSON.stringify(patch)))
    expect(restored.prefs.decisions).toEqual(record.prefs.decisions)
    expect(changes(record,restored)).toEqual({})
    if(r.grade===0)tally.starts++
   }
   tally.stages++
  }
 }
 expect(tally).toEqual({stages:52,completions:8,starts:4})
},50000)

it('does not restart the first hundred after earlier A1 practice in the old course',()=>{
 let p=initialProfile()
 for(const [n,item] of items.flat().filter(i=>(i.priorGrade===undefined?i.grade:i.priorGrade)===0).entries())add(p,item,tasks[n%3],{policy:undefined})
 expect(status(p)).toMatchObject({grade:1,bridge:0})
 const priorA1=items.flat().filter(i=>(i.priorGrade===undefined?i.grade:i.priorGrade)===1)
 for(const item of priorA1.slice(0,35))add(p,item,'choice',{policy:undefined})
 add(p,priorA1[0],'meaning',{policy:undefined,retry:1})
 const diagnostic=add(p,priorA1[0],'choice',{policy:undefined,assessment:true,session:'diagnosis'})
 const q={id:diagnostic.qid,item:diagnostic.item,sense:diagnostic.sense,type:diagnostic.type,words:[],choices:[priorA1[0].ko,'팝콘','악기','가족사진'],gap:0,retry:0}
 p.sessions.diagnosis={...begin('진단',[q],'test'),id:'diagnosis'}
 p=history(p)
 expect(status(p)).toMatchObject({grade:1,bridge:35})
 for(const item of priorA1.slice(35,100))add(p,item,'listen',{policy:undefined})
 expect(status(p)).toMatchObject({grade:1,bridge:100})
 expect(recommend(p).rows.some(r=>r.bridge)).toBe(false)
})

it('reassesses only the assigned member’s legacy word step across sync, backups and re-promotion',()=>{
 const id=crypto.randomUUID()
 const slot='meta/@dayling-course-v1-1-0-0'
 const assignment={...emptyMeta(),updated:++time,tags:['stay','@dayling-reassess-words-v2:'+id]}
 let prior=initialProfile()
 prior.prefs.assessed=0
 prior.prefs.config.grade=0
 const old=items.flat().filter(i=>(i.priorGrade===undefined?i.grade:i.priorGrade)===0)
 const moved=items[0].filter(i=>i.priorGrade===1).slice(0,12)
 expect(old).toHaveLength(264)
 expect(moved).toHaveLength(12)
 for(const [n,item] of [...old,...moved].entries())add(prior,item,tasks[n%3],{policy:undefined})
 add(prior,old[0],'spelling',failure)
 prior.meta[old[0].id]={...emptyMeta(),saved:true,manual:4,memo:'keep'}
 prior=history(prior)
 const original=structuredClone(prior)
 const incoming=applyPatch(prior,{[slot]:assignment})
 expect(changes(prior,incoming)).toEqual({[slot]:assignment})
 const progress=view(incoming)
 const words=()=>promotionFor(bank,progress,1,0,0)
 const signIn=(user:string)=>vi.stubGlobal('daylingAccess',{account:{id:user}})
 try{
  expect(words().grade).toBe(1)
  signIn(crypto.randomUUID())
  expect(words().grade).toBe(1)
  signIn(id)
  expect(status(prior).grade).toBe(1)
  expect(words()).toMatchObject({grade:0,automaticGrade:0,advanced:false,reassessing:true,canAdvance:false,deferred:false})
  expect(words().current.passedAt).toBeUndefined()
  expect(words().current.seen.size).toBe(old.filter(i=>i.grade===0).length+moved.length)
  expect(words().current.priorSeen).toBe(old.length)
  expect(words().current.areas.map(a=>a.minimum)).toEqual([232,232,232])
  expect(words().current.areas[1].latest.get(unitKey(old[0]))?.result).toBe('wrong')
  expect(promotionFor(bank,progress,1,0,2).grade).toBe(2)
  for(let level=2;level<=8;level++){
   const course=promotionFor(bank,progress,level,0,0)
   expect(course.reassessing).toBe(false)
   expect(course.records).toEqual(promotionFor(bank,view(prior),level,0,0).records)
  }
  expect(decide(incoming)).toBe(incoming)
  expect(decide(incoming,false)).toBe(incoming)
  expect(status(mergeBackup(incoming,prior,true)).grade).toBe(0)
  const copy=mergeBackup(incoming,prior)
  for(const p of [copy,mergeProfiles(prior,incoming,prior),mergeProfiles(incoming,prior,prior),verify(JSON.parse(JSON.stringify(incoming)))]){
   expect(status(p).grade).toBe(0)
   expect(changes(prior,p)).toEqual({[slot]:assignment})
   expect(p.meta).toEqual(prior.meta)
  }
  const remaining=recommend(copy,{focus:'remaining',size:20})
  expect(remaining.rows).toHaveLength(20)
  expect(remaining.rows.every(r=>r.item.grade===0&&!words().current.seen.has(unitKey(r.item)))).toBe(true)
  for(const [n,item] of items[0].entries())add(copy,item,tasks[n%3],n%3===1&&n<150?failure:{})
  expect(status(copy)).toMatchObject({grade:0,canAdvance:false})
  for(let i=1;i<150;i+=3)add(copy,items[0][i],tasks[1])
  expect(status(copy)).toMatchObject({grade:0,canAdvance:true,deferred:false})
  const stayed=decide(copy,false)
  const advanced=decide(stayed)
  for(const p of [stayed,mergeProfiles(stayed,copy,prior),mergeProfiles(copy,stayed,prior)]){
   expect(status(p)).toMatchObject({grade:0,canAdvance:true,deferred:true})
  }
  for(const p of [advanced,mergeProfiles(advanced,stayed,copy),mergeProfiles(stayed,advanced,copy)]){
   expect(status(p)).toMatchObject({grade:1,reassessing:false,advanced:true,bridge:12})
   expect(status(p).records[0].passedAt?.id).toBe(status(copy).current.eligibleAt!.id)
   expect(p.prefs.decisions).toHaveLength(1)
   expect(p.prefs.decisions![0].anchor).toBe(status(copy).current.eligibleAt!.id)
   expect(p.attempts).toEqual(copy.attempts)
  }
  signIn(crypto.randomUUID())
  expect(words().grade).toBe(1)
  expect(words().current.grade).toBe(1)
  expect(words().records[0].passedAt).toBeTruthy()
  expect(prior).toEqual(original)
 }finally{vi.unstubAllGlobals()}
},30000)

it('does not turn pre-update answers at 92% into a legacy pass for a different starting path',()=>{
 let p=initialProfile()
 p.prefs.config.grade=3
 answer(p,3)
 p=decide(p)
 for(const [n,item] of items[4].entries())add(p,item,tasks[n%3],{policy:undefined,...(n%13===0?failure:{})})
 expect(status(p)).toMatchObject({grade:4,canAdvance:true})
 p.prefs.config.grade=4
 p=decide(p)
 expect(status(p).grade).toBe(5)
 p.prefs.config.grade=3
 expect(status(p)).toMatchObject({grade:4,canAdvance:true})
})
