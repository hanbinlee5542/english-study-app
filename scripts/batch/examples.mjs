// Review the dictionary links that the reader actually opens in new examples.
// Choices are listed, never counted as a confirmed choice or auto-selected.
import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readAssignments} from '../../src/content/readingRules.ts'
const hash=v=>createHash('sha256').update(v).digest('hex')
const parse=p=>JSON.parse(readFileSync(p,'utf8'))
const name=r=>r.iid.slice(5)+'~'+r.ko.replaceAll(' ','_')
const file='src/content/example-cues.txt'
export function inspect(folder){
 if(!/^\.local\/[\w/-]+$/.test(folder))throw Error('Use local evidence')
 const meta=parse(folder+'/input.json')
 const body=readFileSync(folder+'/catalog.json'), links=readFileSync(folder+'/links.ndjson.gz')
 if(hash(body)!==meta.sha256||hash(links)!==meta.links)throw Error('Snapshot has changed')
 const data=JSON.parse(body)
 const byId=new Map(data.rows.filter(r=>r.level===1&&r.priorGrade===null).map(r=>[r.id,r]))
 const names=new Set([...byId.values()].map(name))
 if(names.size!==byId.size)throw Error('Key collision')
 const rules=readAssignments(readFileSync(file,'utf8'),'example-cues.txt')
 const unresolved=[],examples=[],issues=[]
 const compact=label=>[label[1].toLowerCase(),label[2]]
 let count=0,applied=0
 for(const n of rules.keys())if(!names.has(n))issues.push('Removed source '+n)
 for(const line of gunzipSync(links).toString('utf8').split('\n')){
  if(!line||!line.startsWith('["base-'))continue
  const id=line.split('"',3)[1],row=byId.get(id)
  if(!row)continue
  const [, ,fields]=JSON.parse(line)
  const [sentence,notes,readings]=fields[4][1]
  if(sentence!==row.example)throw Error('Unexpected example '+id)
  const key=name(row),selected=rules.get(key)??new Map()
  for(const [form,target] of selected){
   if(!readings.some(([token,grammar,,sense,variants])=>
    token.toLowerCase()===form&&!grammar&&!variants&&sense[1].toLowerCase()===target.lemma&&sense[2]===target.gloss))
    issues.push('Stale or mismatched '+[key,form,target.lemma,target.gloss,sentence].join('|'))
   else applied++
  }
  const display=[]
  for(const [token,grammar,usage,sense,variants] of readings){
   if(grammar)continue
   count++
   const form=token.toLowerCase()
   if(variants&&!usage)unresolved.push({key,id,form,sentence,translation:row.translation,choices:variants.map(compact)})
   display.push([form,usage??(variants?'?':sense[2])])
  }
  examples.push({id,grade:row.grade,key,sentence,translation:row.translation,display,notes})
 }
 if(examples.length!==byId.size)throw Error('Missing examples')
 unresolved.sort((a,b)=>a.form.localeCompare(b.form,'en')||a.key.localeCompare(b.key,'en'))
 for(const [dest,list] of [['example-open',unresolved],['examples',examples]]){
  const tmp=folder+'/'+dest+'.tmp'
  writeFileSync(tmp,list.map(r=>JSON.stringify(r)+'\n').join(''))
  renameSync(tmp,folder+'/'+dest+'.jsonl')
 }
 return {snapshot:meta.sha256,examples:examples.length,links:count,reviewedLinks:applied,
   open:unresolved.length,groups:new Set(unresolved.map(i=>i.form)).size,issues}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const result=inspect(process.argv[2])
 console.log({...result,issues:result.issues.slice(0,15)})
 if(result.issues.length||result.open&&process.argv.includes('--require-resolved'))process.exitCode=1
}
