// Prioritize a *sense* for review. A frequency or word list match never
// assigns a grade, proves a translation, or authorizes publishing.
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const version='meaning-2'
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const local=/^\.local\/(?:[\w-]+\/)*[\w.-]+$/
const read=path=>JSON.parse(readFileSync(path,'utf8'))
function out(file,body){
 writeFileSync(file+'.part',body)
 renameSync(file+'.part',file)
}
function increase(counts,key){counts[key]=(counts[key]??0)+1}
const key=s=>s.toLowerCase()
const norm=s=>key(s).normalize('NFKC').replace(/[~\s]/gu,'')
const multimap=(rows,f)=>{
 const m=new Map()
 for(const r of rows){const k=f(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}
 return m
}
const levels=[0,1,2]
const isEarly=i=>i.grade===0||i.grade===1&&i.band===2
const tokens=s=>[...s.matchAll(/[a-z]+(?:-[a-z]+)*/gi)].map(m=>key(m[0]))
export function inspect(rows,signals){
 const words=rows.filter(i=>i.level===1&&!i.alias)
 const byEn=multimap(words,i=>key(i.en)),byPrompt=multimap(words,i=>norm(i.prompt))
 const output=[], counts={}, bands={},totals=[0,0,0],newCounts=[0,0,0],deferred=[],upper=[]
 for(const item of words){
  const {grade,band,priorGrade,example,en,ko}=item
  if(levels.includes(grade)){
   totals[grade]++
   if(priorGrade===null)newCounts[grade]++
  }else if((grade===3||grade===4)&&priorGrade===null){
   // Higher additions have a separate count and the same sense-level checks.
   if(grade===3)deferred.push(item.id)
   else upper.push(item.id)
  }else continue
  increase(bands,grade+'/'+(band??(grade===0?1:3)))
  if(priorGrade===undefined&&band==null)continue
  const term=key(en),same=byEn.get(term)
  const spell=term.replace(/-/g,'')
  const segment=tokens(example)
  const frequency=signals?.sub?.[term]?.[0]??null
  const sourceGrades=[...new Set((signals?.yle?.[term]??[]).map(r=>r[0]))].sort()
  const prompts=byPrompt.get(norm(item.prompt)).filter(other=>other.id!==item.id)
  const alternatives=prompts.filter(other=>!(item.answers??[]).some(ans=>key(ans)===key(other.en)))
  const harder=segment.filter(t=>t!==term&&byEn.has(t)&&byEn.get(t).every(i=>i.grade>grade+1))
  const initial=isEarly(item)
  const flags=[]
  if(priorGrade!==null&&priorGrade-grade>=2)flags.push('cross-two')
  if(initial&&sourceGrades.length&&sourceGrades[0]>grade)flags.push('later-list')
  if(initial&&signals&&(frequency==null||frequency<2))flags.push('infrequent-form')
  if(initial&&spell.length>(grade?10:8))flags.push('spelling')
  if(initial&&en.includes('-'))flags.push('compound')
  if(initial&&/[~]|[가-힣]{6,}|[가-힣]+ [가-힣]+ [가-힣]+/.test(ko))flags.push('recall')
  if(initial&&same.length>1&&same[0].ko!==ko)flags.push('other-sense')
  if(initial&&['전치사','접속사','조동사','관사','한정사'].includes(item.part))flags.push('grammar')
  if(initial&&!['감탄사','명사','수사','대명사'].includes(item.part)&&item.topic==='사회')flags.push('abstract')
  if(priorGrade===null&&(segment.length>[7,10,14,16,18][grade]||harder.length))flags.push('example')
  if(alternatives.length)flags.push('ambiguous')
  if(priorGrade===null&&same.some(i=>i.id!==item.id&&i.meanings.some(m=>item.meanings.some(g=>norm(g)===norm(m)))))flags.push('duplicate-gloss')
  if(grade===2&&sourceGrades[0]===0&&same.length===1)flags.push('earlier-list')
  for(const tag of flags)increase(counts,tag)
  // Include all competing meanings and example difficulty in the scope so
  // a newly added neighbor invalidates the exact editorial comparison.
  const scope=[...same,...prompts].map(i=>[i.id,i.grade,i.part,i.prompt,i.meanings,i.answers])
  const fingerprint=sha([version,item.id,item.stamp,item.answers,item.prompt,item.example,item.translation,
    item.tip,item.context,grade,band,priorGrade,scope,flags,sourceGrades,frequency,harder])
  output.push({id:item.id,grade,band,priorGrade,part:item.part,topic:item.topic,ko,en,prompt:item.prompt,example,
    translation:item.translation,tip:item.tip,alternatives:alternatives.map(i=>i.id),harder,flags,
    otherSenses:same.filter(i=>i.id!==item.id).map(i=>[i.ko,i.grade]),fingerprint})
 }
 const score=({flags})=>flags.reduce((n,f)=>n+(['ambiguous','duplicate-gloss'].includes(f)?100:1),0)
 output.sort((a,b)=>score(b)-score(a)||a.grade-b.grade||a.id.localeCompare(b.id,'en'))
 return {rows:output,summary:{version,hasSignals:!!signals,totals,newCounts,newB1:deferred.length,newB2:upper.length,bands,affected:output.length,counts}}
}
export function audit(folder,reference){
 if(!local.test(folder)||folder.endsWith('/..')||reference&&(!local.test(reference)||!reference.endsWith('.json')))throw Error('Use project-local snapshot and signals')
 const info=read(folder+'/input.json')
 const bytes=readFileSync(folder+'/catalog.json')
 if(createHash('sha256').update(bytes).digest('hex')!==info.sha256)throw Error('Catalog changed')
 const {rows}=JSON.parse(bytes)
 if(rows.length!==info.issued||new Set(rows.map(i=>i.id)).size!==rows.length||info.orphaned)throw Error('Invalid catalog')
 const signals=reference?read(reference):null
 const data=inspect(rows,signals)
 const receipts=new Map()
 const decisions=folder+'/placement-review.jsonl'
 if(existsSync(decisions))for(const line of readFileSync(decisions,'utf8').split(/\r?\n/).filter(Boolean)){
  const item=JSON.parse(line)
  if(!item.id||receipts.has(item.id)||!item.fingerprint||!item.reason?.trim()||!item.verdict)throw Error('Invalid decision '+item.id)
  receipts.set(item.id,item)
 }
 const open=data.rows.filter(i=>{
  const receipt=receipts.get(i.id)
  if(receipt?.fingerprint===i.fingerprint&&receipt.verdict==='keep'){
   receipts.delete(i.id)
   return false
  }
  return true
 })
 const summary={...data.summary,catalog:info.sha256,reviewed:data.rows.length-open.length,open:open.length,stale:receipts.size}
 for(const [name,items] of [['placements',data.rows],['placement-open',open]])out(folder+'/'+name+'.jsonl',items.map(i=>JSON.stringify(i)+'\n').join(''))
 out(folder+'/level-summary.json',JSON.stringify(summary,null,2))
 return summary
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const result=audit(process.argv[2],process.argv[3]==='-'?undefined:process.argv[3])
 console.log(result)
 if(process.argv.includes('--require-reviewed')&&(result.open||result.stale))process.exitCode=1
}
