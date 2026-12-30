// Replay synthetic profiles against real release archives. No user data,
// authentication, remote writes or alterations of either archive.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {basename} from 'node:path'
import {unzipSync} from 'fflate'
import {createServer} from 'vite'
import {hash,isolated,collectStudy} from './beta-compile.mjs'

const [priorFile,nextFile]=process.argv.slice(2)
assert(priorFile,'Usage: node scripts/check-course-update.mjs <prior.zip> [next.zip]')
function unpack(path){
 const bytes=readFileSync(path)
 assert.equal(basename(path),hash(bytes)+'.zip','unrecognized archive digest')
 const data=unzipSync(bytes,{filter:entry=>entry.name==='material.json'})
 const material=JSON.parse(Buffer.from(data['material.json']).toString('utf8'))
 assert.equal(material.maxGrade,6)
 return material
}
async function readCourse(material,replacements){
 const app=await createServer({configFile:false,publicDir:false,logLevel:'error',appType:'custom',
  server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},plugins:[isolated(replacements)]})
 globalThis.daylingMaterial=material
 try{
  const mod=name=>app.ssrLoadModule('/src/'+name+'.ts')
  await mod('content/forms')
  const {baseItems:bank,resolved}=await mod('beta/bank')
  const {unitKey,materialState}=await mod('domain/validation')
  const {initialProfile,emptyMeta,skillOf}=await mod('domain/model')
  const {manualChange,manuallyCompleted}=await mod('domain/manualMastery')
  const {editionOf}=await mod('domain/editions')
  const {verify}=await mod('domain/backup')
  const {forStorage}=await mod('domain/courseRecords')
  const {mergeProfiles,changes,applyPatch}=await mod('storage/merge')
  const {buildProgress,summarize}=await mod('domain/progress')
  const {promotionFor,decidePromotion}=await mod('domain/promotion')
  const {begin}=await mod('domain/start')
  const {suggested,useable}=await mod('domain/taskSupport')
  const {check,solutions}=await mod('domain/grade')
  const items=new Map(),index=new Map(bank.map(i=>[i.id,i]))
  for(const item of resolved){
   const id=unitKey(item)
   assert.equal(materialState(item),'verified',id)
   assert(!items.has(id))
   items.set(id,item)
  }
  const restore=data=>verify(JSON.parse(JSON.stringify(forStorage(data))),index)
  const progress=p=>buildProgress(p.attempts,p.prefs.decisions)
  const course=(p,l)=>promotionFor(bank,progress(p),l,p.prefs.assessed,p.prefs.config.grade)
  const tests=new Map()
  for(const item of items.values()){
   const type=item.level===1||item.level===2?'spelling':'write'
   const q={type}
   const answers=solutions(item,q)
   assert(answers.length&&answers.every(a=>check(item,q,a)==='correct'),unitKey(item))
   tests.set(unitKey(item),answers)
  }
  const stats=p=>{
   const v=progress(p)
   return {results:summarize(v.all),words:[...v.states].sort(),wrong:v.wrong.map(t=>t.item),
    due:v.ordered.map(t=>[t.item,t.skill,t.card.due.getTime(),t.card.reps]),days:[...v.days]}
  }
  return {items,unitKey,index,bank,course,initialProfile,emptyMeta,skillOf,manualChange,manuallyCompleted,restore,tests,editionOf,
   stats,progress,begin,decidePromotion,suggested,useable,mergeProfiles,changes,applyPatch}
 }finally{
  delete globalThis.daylingMaterial
  await app.close()
 }
}
function sample(c,level){
 const p=c.initialProfile()
 p.prefs.config.grade=0
 p.prefs.config.level=level
 p.prefs.assessed=0
 p.seconds['2026-12-23-sample']=121
 const state=c.course(p,level).current
 const first=state.units.values().next().value
 const session=c.begin('이전 세트',[{item:first.id,id:'oldQ',type:'meaning',retry:0,words:[],gap:0,choices:[]}])
 p.sessions[session.id]=session
 return {p,state,session}
}
let n=1755000000000
function submit(c,sample,item,type,policy='choice',miss=false){
 const id=(policy==='bridge'?'p2a-':policy==='choice'?'p2-':'a')+(++n)
 const a={id,qid:'q'+n,session:sample.session.id,type,item:item.id,time:n,updated:n,
  result:miss?'wrong':'correct',answer:miss?'wrong':c.skillOf[type]===4||type==='spelling'?item.en:item.ko,
  rating:miss?1:3,assessment:false,hint:false,duration:3,retry:0}
 if(policy)a.policy=policy
 if(item.level<=2)a.sense=item.ko
 if(c.editionOf(item))a.edition=c.editionOf(item)
 sample.p.attempts[id]=a
}
function qualify(c,s){
 const {state:r}=s
 for(const item of r.units.values()){
  const visited=new Set()
  for(const t of c.suggested(r.level)){
   if(!c.useable(item,t)||visited.has(c.skillOf[t]))continue
   submit(c,s,item,t)
   visited.add(c.skillOf[t])
  }
 }
 const decision=c.course(s.p,r.level)
 assert(decision.canAdvance)
 const accepted=c.decidePromotion(s.p,c.bank,decision,'advance',++n)
 assert.equal(c.course(accepted,r.level).grade,1)
 return accepted
}
const current=await collectStudy('all')
const before=await readCourse(unpack(priorFile),current.replacements)
const after=await readCourse(nextFile?unpack(nextFile):current.material,current.replacements)
let edited=0,higher=0,lower=0
const moved=[]
for(const [key,old] of before.items){
 const item=after.items.get(key)
 assert(item,'lost definition '+key)
 for(const name of ['id','en','ko','level','ipa'])assert.equal(item[name],old[name],key+' '+name)
 assert.equal(old.priorGrade===undefined?old.grade:old.priorGrade,item.priorGrade===undefined?item.grade:item.priorGrade,key)
 if(key==='base-intro-a-short-nap|짧은 낮잠'&&before.tests.get(key)?.length===1){
  assert.deepEqual(before.tests.get(key),['a short nap'])
  assert.deepEqual(after.tests.get(key),['a short nap','short nap','cat nap','catnap'])
 }else assert.deepEqual(before.tests.get(key),after.tests.get(key),key)
 if(item.grade!==old.grade){
  assert.equal(item.level,1)
  moved.push(old)
  if(item.grade>old.grade)higher++
  else lower++
 }
 if(item.example!==old.example)edited++
}
const result={prior:before.items.size,current:after.items.size,higher,lower,edited,levels:[]}
function unchanged(p){
 const old=before.restore(p),saved=after.restore(old)
 assert.deepEqual(saved,old)
 assert.deepEqual(after.stats(saved),before.stats(old))
 const peer=after.initialProfile()
 const reloaded=after.restore(after.applyPatch(peer,after.changes(peer,saved)))
 assert.deepEqual(reloaded,saved)
 const merged=after.mergeProfiles(saved,reloaded,peer)
 assert.deepEqual(after.restore(merged),saved)
 return saved
}
for(const level of [1,2,3,4]){
 const s=sample(before,level),t=sample(after,level)
 assert.equal(t.state.seen.size,0)
 const earned=qualify(before,s)
 const preserved=unchanged(earned)
 assert.equal(after.course(preserved,level).grade,1)
 assert.equal(after.course(preserved,level).records[0].passedAt?.id,before.course(earned,level).records[0].passedAt?.id)
 const pending=after.course(after.restore(s.p),level)
 assert.equal(pending.grade,0)
 assert.equal(pending.current.seen.size,[...s.state.units.keys()].filter(k=>t.state.units.has(k)).length)
 const fresh=qualify(after,t)
 assert.equal(after.course(after.restore(fresh),level).grade,1)
 const summary=r=>[r.units.size,r.required,...r.areas.map(a=>a.minimum)]
 result.levels.push({level,before:summary(s.state),after:summary(t.state),unconfirmed:pending.current.seen.size,
   accepted:after.course(preserved,level).grade,fresh:after.course(fresh,level).grade})
}
const partial=sample(before,1)
for(const [idx,item] of moved.entries()){
 submit(before,partial,item,'spelling','choice',idx%5===0)
 const m=partial.p.meta[item.id]??before.emptyMeta()
 partial.p.meta[item.id]={...m,updated:++n,saved:true,favorite:true,memo:'old',...before.manualChange(m,item,4)}
}
const updated=unchanged(partial.p)
const relocated=after.course(updated,1)
for(const i of moved){
 const k=before.unitKey(i)
 assert(after.manuallyCompleted(updated.meta,after.items.get(k)),k)
 const owners=relocated.records.filter(r=>r.seen.has(k))
 assert.equal(owners.length,1,k)
 assert.equal(owners[0].grade,after.items.get(k).grade)
}
const legacy=sample(before,1)
const prior=before.course(legacy.p,1).records.flatMap(r=>[...r.units.values()]).filter(i=>(i.priorGrade===undefined?i.grade:i.priorGrade)===0)
for(const [j,item] of prior.entries())submit(before,legacy,item,before.suggested(1)[j%3],null)
assert.equal(before.course(legacy.p,1).grade,1)
assert.equal(after.course(unchanged(legacy.p),1).grade,1)
const bridge=sample(before,1)
bridge.p=qualify(before,bridge)
for(const i of [...before.course(bridge.p,1).current.units.values()].slice(0,47))submit(before,bridge,i,'spelling','bridge')
assert.equal(after.course(unchanged(bridge.p),1).bridge,47)
console.log(JSON.stringify({...result,legacy:prior.length,bridge:47,manual:moved.length,
 wrong:after.stats(updated).wrong.length,history:'storage backup patch merge replay',archive:!!nextFile}))
