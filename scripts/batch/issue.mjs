// Materialize reviewed receipts. No machine check can sign off an unreviewed
// translation. The sole derived case is an exactly reversible placement edit.
import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const sha=s=>createHash('sha256').update(s).digest('hex')
const text=path=>readFileSync(path,'utf8').replace(/\r\n/g,'\n')
const parse=path=>JSON.parse(text(path))
export function checkKey(r){
 return sha(JSON.stringify([r.id,r.grade,r.edition,r.stamp,r.linked,r.prompt,r.answers,r.meanings,r.alias]))
}
// Compare rendered Korean prompts for both word and phrase cards, including
// legacy cards not scheduled for a placement review. Keep spelling and case
// exact, since a learner may have enabled strict grading.
export function gradingConflicts(rows){
 const prompts=new Map()
 for(const row of rows){
  if(row.level>2)continue
  const key=row.group??row.prompt.normalize('NFKC').replace(/[\s~∼]/gu,'')
  if(!key||!row.answers?.includes(row.en))throw Error('Missing P02 answer '+row.id)
  const group=prompts.get(key)??[]
  group.push(row)
  prompts.set(key,group)
 }
 const groups=[]
 for(const [prompt,items] of prompts){
  if(items.length<2)continue
  const expected=[...new Set(items.flatMap(i=>i.answers))].sort()
  const rejected=items.flatMap(i=>{
   const missing=expected.filter(v=>!i.answers.includes(v))
   return missing.length?[{id:i.id,missing}]:[]
  })
  if(rejected.length)groups.push({prompt,rejected})
 }
 return groups
}
function put(dest,body){
 const tmp=dest+'.partial'
 writeFileSync(tmp,body)
 renameSync(tmp,dest)
}
export function prepare(folder,apply=false){
 if(!/^\.local\/[\w/-]+$/.test(folder))throw Error('Invalid job folder')
 const job=parse(folder+'/input.json')
 if(job.catalog!==folder+'/catalog.json'||sha(readFileSync(job.catalog))!==job.sha256)throw Error('Changed snapshot')
 const {rows,orphaned}=parse(job.catalog)
 if(orphaned.length||new Set(rows.map(r=>r.id)).size!==rows.length||rows.length!==job.issued)throw Error('ID mismatch')
 const reviewed=new Map()
 if(existsSync(folder+'/review.jsonl')){
  for(const line of text(folder+'/review.jsonl').split('\n').filter(Boolean)){
   const r=JSON.parse(line)
   if(r.verdict!=='keep'||!r.reason?.trim()||!r.evidence?.length||reviewed.has(r.id)||!r.fingerprint)throw Error('Invalid review evidence '+r.id)
   reviewed.set(r.id,r)
  }
 }
 const open=[],work=new Map(),added=new Map()
 let projected=0,checked=0
 for(const r of rows){
  if(r.proof&&r.state==='verified')continue
  if(r.state==='excluded'||(r.level<=2&&(!r.valid||r.record!==r.id)))throw Error('Unsafe or invalid '+r.id)
  const review=reviewed.get(r.id)
  if(r.placementOnly&&r.batch){
   projected++
  }else if(review&&review.fingerprint===checkKey(r)){
   checked++
   reviewed.delete(r.id)
  }else{
   open.push({id:r.id,fingerprint:checkKey(r),batch:r.batch,grade:r.grade,en:r.en,ko:r.ko,
    example:r.example,translation:r.translation,tip:r.tip,context:r.context,ipa:r.ipa,prompt:r.prompt,answers:r.answers})
   continue
  }
  const change=!r.batch||(r.receiptGrade??r.priorGrade??r.grade)!==r.grade
  const batch=!change?r.batch:r.iid?.startsWith('base-intro-')?'intro-'+r.grade+'-pairs':
   'starter-'+r.grade+'-'+(r.batch?'placed':'new')
  if(!/^[-a-z0-9]+$/i.test(batch))throw Error('Invalid target')
  work.set(r.id,{r,batch})
  if(change){
   const list=added.get(batch)??[]
   list.push(r)
   added.set(batch,list)
  }
 }
 put(folder+'/needs-review.jsonl',open.map(r=>JSON.stringify(r)+'\n').join(''))
 const conflicts=gradingConflicts(rows)
 put(folder+'/grading-conflicts.jsonl',conflicts.map(c=>JSON.stringify(c)+'\n').join(''))
 const summary={projected,checked,pending:open.length,unused:reviewed.size,gradingConflicts:conflicts.length,applied:false}
 if(!apply||open.length||reviewed.size||conflicts.length){
  if(apply)throw Error('Unresolved editorial evidence '+JSON.stringify(summary))
  return summary
 }
 const updates=new Map()
 for(const type of ['validation','evidence']){
  const root='content/'+type
  const emit=r=>type==='validation'?r.id+'|'+r.edition+'|'+r.stamp:r.id+'|'+r.linked
  const touched=new Set()
  for(const name of readdirSync(root).filter(f=>f.endsWith('.txt'))){
   const path=root+'/'+name
   const original=text(path)
   const lines=original.split('\n').flatMap(s=>{
    if(!s||s.startsWith('#')||s.startsWith('@'))return [s]
    const id=s.split('|',2).join('|'),task=work.get(id)
    if(!task)return [s]
    if(task.r.batch!==name.slice(0,-4)||touched.has(id))throw Error('Moved source receipt '+id)
    touched.add(id)
    return task.batch===task.r.batch?[emit(task.r)]:[]
   })
   const body=lines.join('\n')
   if(original!==body)updates.set(path,body)
  }
  for(const [id,{r}] of work)if(r.batch&&!touched.has(id))throw Error('Missing '+type+' '+id)
  for(const [batch,list] of added){
   const dest=root+'/'+batch+'.txt'
   const begin=type==='validation'?'# 뜻 단위 검증 기록\n@'+list[0].grade+'\n':''
   const original=updates.get(dest)??(existsSync(dest)?text(dest):begin)
   updates.set(dest,original+list.map(emit).join('\n')+'\n')
  }
 }
 const pending=folder+'/proposed'
 mkdirSync(pending,{recursive:true})
 const manifest=[]
 for(const [dest,body] of updates){
  const src=pending+'/'+dest.replaceAll('/','-')
  put(src,body)
  manifest.push({src,dest,prior:existsSync(dest)?sha(text(dest)):null,result:sha(body)})
 }
 put(folder+'/proposed.json',JSON.stringify({input:job.sha256,manifest}))
 // Both ledgers are staged completely before replacing a single file.
 return {...summary,files:manifest.length}
}
export function applyProposed(folder){
 if(!/^\.local\/[\w/-]+$/.test(folder))throw Error('Invalid job folder')
 const {input,manifest:list}=parse(folder+'/proposed.json')
 if(!Array.isArray(list)||input!==sha(readFileSync(folder+'/catalog.json')))throw Error('Stale staged receipts')
 if(gradingConflicts(parse(folder+'/catalog.json').rows).length)throw Error('Resolve P02 conflicts before applying receipts')
 const approved=[]
 for(const {src,dest,prior,result} of list){
  if(!/^content\/(validation|evidence)\/[-a-z0-9]+\.txt$/i.test(dest)||
     src!==folder+'/proposed/'+dest.replaceAll('/','-')||sha(text(src))!==result)throw Error('Bad stage '+dest)
  const current=existsSync(dest)?sha(text(dest)):null
  if(current===result)continue
  if(current!==prior)throw Error('Concurrent edit '+dest)
  approved.push({src,dest})
 }
 for(const {src,dest} of approved)put(dest,text(src))
 return {applied:true,updated:approved.length}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [, ,folder,action]=process.argv
 console.log(action==='apply'?applyProposed(folder):prepare(folder,action==='stage'))
}
