// A stable list of exact editorial tasks. Display related changes side by side.
// A row in review-index.jsonl is NOT a decision. The editor names its key and
// the reason for keeping this exact version. review.mjs still checks all rows.
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {checkKey} from './issue.mjs'

const sha=b=>createHash('sha256').update(b).digest('hex')
const local=/^\.local\/(?:[\w-]+\/)*[\w-]+(?:\.jsonl?)?$/
const changes=new Set(['source','grading','new','placement','restore'])
const separate=new Set(['tokens','meaning'])
export function index(queue,catalog){
 const groups=new Map(),keys=new Set(),seen=new Set(),byId=new Map(catalog.map(i=>[i.id,i]))
 for(const {type,fingerprint,body} of queue){
  if(!/^[a-f0-9]{64}$/.test(fingerprint)||seen.has(fingerprint))throw Error('Unexpected task')
  seen.add(fingerprint)
  if(!changes.has(type)&&!separate.has(type))throw Error('Unexpected type '+type)
  const single=changes.has(type)&&(!body.uses||body.uses.length===1)
  const id=single?(body.id??body.uses?.[0][0]):undefined
  if(single&&!byId.has(id))throw Error('Missing sense '+id)
  const name=single?id:fingerprint
  if(!groups.has(name))groups.set(name,{id,tasks:[],evidence:{}})
  const row=groups.get(name)
  if(row.evidence[type])throw Error('Duplicate '+type+' for '+id)
  row.tasks.push({type,fingerprint})
  row.evidence[type]=body
 }
 const entries=[]
 for(const {id,tasks,evidence} of groups.values()){
  const item=byId.get(id)
  const key=sha(JSON.stringify([item?checkKey(item):null,tasks]))
  if(keys.has(key))throw Error('Review key collision')
  keys.add(key)
  entries.push({key,id,tasks,item,evidence})
 }
 return entries
}

export function choose(entries,selected){
 const rows=new Map(entries.map(i=>[i.key,i]))
 if(!Array.isArray(selected)||!selected.length)throw Error('Select one or more individual review keys')
 const result=[]
 for(const {key,reason,verdict} of selected){
  const row=rows.get(key)
  if(!row||verdict!=='keep'||typeof reason!=='string'||reason.trim().length<10)
   throw Error('Unknown, changed, repeated or unfinished review key '+key)
  rows.delete(key)
  for(const task of row.tasks)result.push({...task,reason,verdict})
 }
 return result
}
function parseLines(s){return s.trimEnd().split('\n').filter(Boolean).map(line=>JSON.parse(line))}
function put(f,s){const tmp=f+'.'+process.pid+'.part';writeFileSync(tmp,s);renameSync(tmp,f)}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [folder,choices,dest,...extra]=process.argv.slice(2)
 if(!local.test(folder)||!!choices!==!!dest||extra.length||
  choices&&(!local.test(choices)||!local.test(dest)||!dest.endsWith('.json')||existsSync(dest)))
  throw Error('Usage: node scripts/batch/review-index.mjs .local/<folder> [<selected.json> <new-file.json>]')
 const root=folder+'/'
 const {catalog,queue}=JSON.parse(readFileSync(root+'review-summary.json','utf8'))
 const tasks=readFileSync(root+'review-queue.jsonl','utf8')
 const source=readFileSync(root+'catalog.json','utf8')
 if(sha(tasks)!==queue||sha(source)!==catalog)throw Error('Stale input. Regenerate the review queue.')
 const entries=index(parseLines(tasks),JSON.parse(source).rows)
 if(choices){
  const picked=choose(entries,JSON.parse(readFileSync(choices,'utf8')))
  writeFileSync(dest,JSON.stringify(picked),{flag:'wx'})
  console.log({selected:picked.length,recorded:false})
 }else{
  put(root+'review-index.jsonl',entries.map(i=>JSON.stringify(i)+'\n').join(''))
  console.log({indexed:entries.length,checks:entries.reduce((n,i)=>n+i.tasks.length,0),recorded:false})
 }
}
