// Exact editorial decisions, kept separately from machine checks. No passing
// default, blanket inclusion, or reuse across changed examples or uses.
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {changes} from './changes.mjs'
import {audit} from './level-audit.mjs'
import {inspect} from './examples.mjs'
import {checkKey,gradingConflicts,prepare} from './issue.mjs'
const schema='sense-review-1'
const hash=body=>createHash('sha256').update(body).digest('hex')
const key=rec=>hash(JSON.stringify([schema,rec]))
const read=f=>JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,''))
const lines=f=>readFileSync(f,'utf8').trimEnd().split('\n').filter(Boolean).map(s=>JSON.parse(s))
const text=arr=>arr.map(row=>JSON.stringify(row)+'\n').join('')
function write(f,body){
 const tmp=f+'.'+process.pid+'.tmp'
 writeFileSync(tmp,body)
 renameSync(tmp,f)
}
function local(f){
 if(!/^\.local\/(?:[\w-]+\/)*[\w.-]+$/.test(f)||f.includes('..'))throw Error('Expected a local evidence path')
}
const selections=records=>{
 const out=new Map()
 for(const entry of records){
  if(entry.schema!==schema||entry.verdict!=='keep'||!/^[a-f0-9]{64}$/.test(entry.fingerprint)||
    !entry.type||typeof entry.reason!=='string'||entry.reason.trim().length<10||
    out.has(entry.fingerprint))throw Error('Invalid or duplicate decision')
  out.set(entry.fingerprint,entry)
 }
 return out
}
export function makeQueue(rows,placements,examples,groups,affected){
 const source=new Map(rows.map(i=>[i.id,i]))
 const issued=new Map(affected.map(i=>[i.id,i]))
 const links=new Map(examples.map(i=>[i.id,i]))
 const queue=[],byId=new Map(),byChange=new Map(),placementIds=new Map()
 function add(type,body,ids){
  const fingerprint=key([type,body])
  queue.push({fingerprint,type,body})
  for(const id of new Set(ids)){
   if(!source.has(id))throw Error('Unidentified use '+id)
   if(!byId.has(id))byId.set(id,[])
   byId.get(id).push(fingerprint)
  }
  return fingerprint
 }
 const newIds=new Map()
 for(const group of groups){
  if(group.type!=='new')continue
  const id=group.to[0]
  if(!source.has(id)||newIds.has(id))throw Error('Invalid addition '+id)
  newIds.set(id,group.sig)
 }
 // Read one complete new word, including prompt, pronunciation, example
 // and alternatives. It has to be approved for placement AND content.
 for(const row of placements){
  const item=source.get(row.id)
  if(!item||placementIds.has(row.id))throw Error('Invalid placement '+row.id)
  const word=newIds.get(row.id)
  if(word&&!links.has(row.id))throw Error('Missing example '+row.id)
  const id=add(word?'new':'placement',{...row,content:checkKey(item),ipa:item.ipa,
   answers:item.answers,meanings:item.meanings,context:item.context,reading:links.get(row.id)},[row.id])
  placementIds.set(row.id,id)
  if(word)byChange.set(word,id)
 }
 for(const group of groups){
  if(group.type==='new'&&byChange.has(group.sig))continue
  if(!group.uses?.length||byChange.has(group.sig))throw Error('Invalid change group')
  const ids=group.uses.map(([id])=>id)
  // A link decision is scoped to the exact set of surrounding sentences,
  // including their translations. An added context must be inspected again.
  const body={...group,translations:ids.map(id=>{
   const r=source.get(id)
   if(!r)throw Error('Missing use '+id)
   return [r.ko,r.translation,r.context]
  })}
  if(['new','source','grading'].includes(group.type))body.details=ids.map(id=>{
   const {en,example,tip,part,grade,ipa,meanings,answers,prompt}=source.get(id)
   return {en,example,tip,part,grade,ipa,meanings,answers,prompt}
  })
  byChange.set(group.sig,add(group.type,body,ids))
 }
 for(const {id,kinds,fingerprint,uses} of affected){
  if(checkKey(source.get(id))!==fingerprint)throw Error('Stale change '+id)
  if(kinds.includes('reverted-grade'))add('restore',{id,fingerprint,grade:source.get(id).grade},[id])
  for(const use of uses)if(!byId.get(id)?.includes(byChange.get(use)))throw Error('Untracked use '+id)
 }
 for(const r of rows)if(!(r.proof&&r.state==='verified'||r.placementOnly&&r.batch)&&!issued.has(r.id))
  throw Error('Missing comparison '+r.id)
 return {queue,byId,placementIds}
}
export function evaluate(plan,records){
 const known=selections(records),matched=new Map(),open=[],counts={}
 for(const row of plan.queue){
  const receipt=known.get(row.fingerprint)
  const stats=counts[row.type]??={total:0,reviewed:0}
  stats.total++
  if(receipt?.type===row.type){
   matched.set(row.fingerprint,receipt)
   stats.reviewed++
  }else open.push(row)
 }
 const decisions=new Map()
 for(const [id,need] of plan.byId){
  if(need.length&&need.every(fp=>matched.has(fp)))decisions.set(id,need.map(fp=>matched.get(fp)))
 }
 return {open,counts,decisions,matched}
}
export function record(queue,existing,choice){
 const seen=selections(existing),available=new Map(queue.map(row=>[row.fingerprint,row]))
 if(!Array.isArray(choice)||!choice.length)throw Error('Empty review')
 for(const decision of choice){
  const {fingerprint,type}=decision
  const row=available.get(fingerprint)
  if(!row||type!==row.type||row.fingerprint!==key([type,row.body]))throw Error('Decision outside this review')
  if(seen.has(fingerprint))throw Error('Already reviewed '+fingerprint)
  if(row.body.flags?.some(f=>['duplicate-gloss','ambiguous'].includes(f))||
    row.body.reading?.display.some(([,gloss])=>gloss==='?'))throw Error('Resolve source before review '+row.body.id)
  const entry={schema,fingerprint,type,reason:decision.reason,verdict:decision.verdict}
  selections([entry])
  seen.set(fingerprint,entry)
 }
 return [...seen.values()]
}
function ledger(path){
 local(path)
 if(!path.endsWith('.jsonl'))throw Error('Expected decisions file')
 return existsSync(path)?lines(path):[]
}
export function review(reference,folder,signals,journal,emit=false){
 for(const p of [folder,reference,signals,journal])local(p)
 const base=folder+'/',info=read(base+'input.json')
 // Always regenerate comparisons from the original inspected catalog.
 changes(reference,folder)
 const examples=inspect(folder)
 const levels=audit(folder,signals)
 const rows=read(base+'catalog.json').rows
 const placements=lines(base+'placements.jsonl')
 const plan=makeQueue(rows,placements,lines(base+'examples.jsonl'),lines(base+'groups.jsonl'),lines(base+'affected.jsonl'))
 const state=evaluate(plan,ledger(journal))
 const queue=text(state.open)
 write(base+'review-queue.jsonl',queue)
 const collisions=gradingConflicts(rows)
 write(base+'grading-conflicts.jsonl',text(collisions))
 const summary={schema,catalog:info.sha256,queue:hash(queue),counts:state.counts,open:state.open.length,
   exampleIssues:examples.issues.length,unresolved:examples.open,
   gradingConflicts:collisions.length,
   conflicts:collisions.length+(levels.counts['duplicate-gloss']??0)}
 write(base+'review-summary.json',JSON.stringify(summary,null,2))
 if(!emit)return summary
 if(summary.open||summary.exampleIssues||summary.unresolved||summary.conflicts)
  throw Error('Open editorial checks '+JSON.stringify(summary))
 const receipt=(id,fingerprint,list)=>{
  if(!list?.length)throw Error('Missing decision '+id)
  return {id,fingerprint,verdict:'keep',reason:[...new Set(list.map(r=>r.reason))].join(' / '),
   evidence:list.map(r=>r.fingerprint)}
 }
 const levelsDone=placements.map(i=>receipt(i.id,i.fingerprint,[state.matched.get(plan.placementIds.get(i.id))]))
 const targets=rows.filter(i=>!(i.proof&&i.state==='verified'||i.placementOnly&&i.batch))
 const completed=targets.map(i=>receipt(i.id,checkKey(i),state.decisions.get(i.id)))
 write(base+'placement-review.jsonl',text(levelsDone))
 write(base+'review.jsonl',text(completed))
 const final=audit(folder,signals),result=prepare(folder)
 if(final.open||final.stale||result.pending||result.unused)throw Error('Receipt mismatch')
 return {...summary,placements:levelsDone.length,receipts:result}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [action,...args]=process.argv.slice(2)
 if(action==='record'){
  const [folder,journal,file]=args
  for(const p of [folder,journal,file])local(p)
  const base=folder+'/',previous=ledger(journal),meta=read(base+'review-summary.json')
  if(hash(readFileSync(base+'catalog.json'))!==meta.catalog||hash(readFileSync(base+'review-queue.jsonl'))!==meta.queue)
   throw Error('Stale queue')
  const entries=record(lines(base+'review-queue.jsonl'),previous,read(file))
  write(journal,text(entries))
  console.log({added:entries.length-previous.length,total:entries.length})
 }else if(['list','emit'].includes(action)&&args.length===4)console.log(review(...args,action==='emit'))
 else throw Error('Expected list/emit <issued> <snapshot> <signals> <journal> or record <snapshot> <journal> <decisions.json>')
}
