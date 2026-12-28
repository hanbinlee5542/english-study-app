// Compare the displayed content, including each dictionary link. Reviewers
// can inspect one change across every use without losing the source IDs.
import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {checkKey} from './issue.mjs'
const hash=(bytes,tag=false)=>createHash('sha256').update(bytes).digest(tag?'base64url':'hex').slice(0,tag?16:64)
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function traces(folder){
 if(!/^\.local\/[\w/-]+$/.test(folder))throw Error('Use local snapshots')
 const info=JSON.parse(readFileSync(folder+'/input.json','utf8'))
 const body=readFileSync(folder+'/catalog.json'),links=readFileSync(folder+'/links.ndjson.gz')
 if(hash(body)!==info.sha256||hash(links)!==info.links)throw Error('Changed snapshot')
 const catalog=JSON.parse(body)
 const rows=new Map(catalog.rows.map(r=>[r.id,r]))
 if(rows.size!==info.issued||catalog.orphaned.length)throw Error('Missing rows')
 const index=new Map()
 for(const line of gunzipSync(links).toString('utf8').trim().split('\n')){
  const [id,stamp,value,firstStamp]=JSON.parse(line)
  if(index.has(id)||value[0]!==rows.get(id)?.stamp||hash(JSON.stringify(value),true)!==rows.get(id)?.linked)throw Error('Changed evidence '+id)
  index.set(id,{row:rows.get(id),stamp,value,firstStamp})
 }
 if(index.size!==rows.size)throw Error('Incomplete trace')
 return index
}
const label=row=>row?.slice(0,-1)
const view=link=>[...link.slice(0,3),label(link[3]),link[4]?.map(label)??null]
const flat=links=>links.map(view)
const ids=links=>links.map(v=>v[0].toLowerCase()).join(' ')
function emit(path,items){
 writeFileSync(path+'.new',items.map(i=>JSON.stringify(i)+'\n').join(''))
 renameSync(path+'.new',path)
}
export function changes(prior,folder){
 const ref=traces(prior),next=traces(folder),ledger=[],groups=new Map(),counts={}
 if([...ref.values()].some(e=>!e.row.proof||e.row.state!=='verified'))throw Error('Unapproved reference')
 const add=(bucket,context,id)=>{
  const sig=hash(JSON.stringify(bucket))
  if(!groups.has(sig))groups.set(sig,{sig,...bucket,uses:[]})
  groups.get(sig).uses.push([id,context])
  return sig
 }
 for(const [id,from] of ref)if(!next.has(id))throw Error('Missing prior ID '+id)
 for(const [id,{row,stamp,value,firstStamp}] of next){
  const from=ref.get(id)
  const flags=new Set(),uses=[]
  const flag=(type,prev,to,context)=>{
   flags.add(type)
   uses.push(add({type,prev,to},context,id))
  }
  const newAnswers=[row.prompt,row.answers,row.meanings]
  if(!from){
   flag('new',null,[id,stamp,row.linked,newAnswers],row.example)
  }else{
   const before=from.value
   const oldAnswers=[from.row.prompt,from.row.answers,from.row.meanings]
   if(stamp!==before[0]&&firstStamp!==before[0]||!same(before.slice(1,4),value.slice(1,4))){
    flag('source',[id,before[0]],[id,stamp],row.en)
   }
   if(!same(newAnswers,oldAnswers))flag('grading',oldAnswers,newAnswers,row.en)
   if(!same(before[4].map(t=>t?.[0]),value[4].map(t=>t?.[0])))flag('readings',before[4],value[4],row.en)
   else for(let n=0;n<before[4].length;n++){
    if(!before[4][n])continue
    const [line,oldNotes,was]=before[4][n], [,notes,now]=value[4][n]
    if(!same(oldNotes,notes))flag('notes',oldNotes,notes,line)
    if(ids(was)!==ids(now)){
     flag('tokens',flat(was),flat(now),line)
     continue
    }
    for(let k=0;k<was.length;k++){
     const left=view(was[k]),right=view(now[k])
     if(same(left,right))continue
     const type=!same(left.slice(0,4),right.slice(0,4))?'meaning':!left[4]?'new-choices':'choices'
     flag(type,left,right,line)
    }
   }
  }
  if(!flags.size&&!(row.proof&&row.state==='verified')&&!row.placementOnly)flags.add('reverted-grade')
  if(flags.size)ledger.push({id,kinds:[...flags],fingerprint:checkKey(row),uses})
 }
 for(const [,group] of groups){
  counts[group.type]??={groups:0,uses:0}
  counts[group.type].groups++
  counts[group.type].uses+=group.uses.length
 }
 emit(folder+'/affected.jsonl',ledger)
 emit(folder+'/groups.jsonl',[...groups.values()].sort((a,b)=>b.uses.length-a.uses.length))
 console.log({prior:ref.size,current:next.size,affected:ledger.length,counts})
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)changes(...process.argv.slice(2))
