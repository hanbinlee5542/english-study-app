// Finite retakes of selected sentence readings. The output catalog is
// independent of the published catalog and never changes a learner record.
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {adjust,alternatives,connectedAlternatives,readingStamp} from '../clarity.mjs'

const hash=x=>createHash('sha256').update(x).digest('hex')
const read=p=>readFileSync(p,'utf8')
const lines=file=>read(file).split(/\r?\n/u).filter(Boolean).map(s=>JSON.parse(s))
function save(f,data){
 const s=JSON.stringify(data),temp=f+'.'+process.pid+'.tmp'
 if(existsSync(f)&&read(f)!==s)throw Error('Keep previous batch in its own folder '+f)
 writeFileSync(temp,s)
 renameSync(temp,f)
 return hash(s)
}
function check(folder){
 if(!/^\.local\/(?:[\w-]+\/)*[\w-]+$/.test(folder))throw Error('Expected local folder')
}
function input(folder){
 check(folder)
 const outcomes=folder+'/differences.jsonl',meta=JSON.parse(read(folder+'/summary.json'))
 if(!meta.scoped||meta.missing||!meta.checked||meta.differences!==hash(read(outcomes)))throw Error('Incomplete decode report '+folder)
 return {meta,changes:lines(outcomes)}
}
export function plan(source,out,step,...previous){
 check(out)
 if(!Number.isInteger(step)||step<0||step>5)throw Error('Expected zero-based alternative')
 const {meta,changes}=input(source)
 const proposals=previous[0]==='--joins'?connectedAlternatives:alternatives
 if(proposals===connectedAlternatives)previous.shift()
 const already=new Set()
 for(const folder of previous){
  check(folder)
  const prior=JSON.parse(read(folder+'/selection.json'))
  if(prior.pins!==meta.receipts||prior.picks!==hash(read(folder+'/picks.json').trimEnd()))throw Error('Stale previous proposal')
  for(const [key] of JSON.parse(read(folder+'/picks.json')))already.add(key)
 }
 const clips=[],rows=[]
 for(const item of changes){
  if(already.has(item.id))continue
  if(['same','signal-or-feedback','decoder-repeat','notation'].includes(item.kind))continue
  const choice=proposals(item)[step]
  if(!choice)continue
  const after=adjust(item.recipe,choice)
  if(!after||after===item.recipe)throw Error('Ineffective retake '+item.id)
  clips.push([hash(after),item.id,after])
  rows.push([item.id,choice,item.recipe,after,item.receipt])
 }
 if(!rows.length)throw Error('No proposals')
 mkdirSync(out,{recursive:true})
 const catalog=out+'/proposals.json',sha256=save(catalog,clips)
 const state={catalog,sha256,links:clips.length}
 save(out+'/plan.json',state)
 save(out+'/origins.json',{source,step,pins:meta.receipts,rows,sha256})
 return state
}
export function exportSelected(source,out,folders){
 const {meta,changes}=input(source)
 const byKey=new Map(changes.map(row=>[row.id,row]))
 const picks=new Map()
 check(out)
 for(const folder of folders){
  check(folder)
  const prior=JSON.parse(read(folder+'/selection.json')),p=read(folder+'/picks.json')
  if(prior.pins!==meta.receipts||prior.picks!==hash(p.trimEnd()))throw Error('Retake report out of date')
  for(const [key,mode,old,after,ref,proof] of JSON.parse(p)){
   const row=byKey.get(key)
   if(!row||row.recipe!==old||ref!==row.receipt||!proof||![...alternatives(row),...connectedAlternatives(row)].includes(mode)||
      picks.has(key)||adjust(old,mode)!==after)throw Error('Unverified or duplicate phrase '+key)
   picks.set(key,[mode,readingStamp(key,old,after)])
  }
 }
 return saveSelection(out,picks)
}
function saveSelection(out,picks){
 check(out)
 if(!picks.size)throw Error('No accepted phrases')
 const entries=[...picks.keys()].sort().map(key=>' '+JSON.stringify([key,picks.get(key)])+',')
 mkdirSync(out,{recursive:true})
 const body=['// Generated with batch/phrases.mjs select. Connected sentence audio only.',
  '// Each pin covers text, previous reading and selected retake together.',
  'export const focus=new Map([',...entries,'])',''].join('\n')
 const file=out+'/selected-readings.mjs'
 if(existsSync(file)&&read(file)!==body)throw Error('Use a fresh selection folder')
 writeFileSync(file+'.part',body)
 renameSync(file+'.part',file)
 return {selected:picks.size,file,sha:hash(body)}
}
// New clarity passes may use a newer transcript report. Keep both sets
// of pins without executing any code from the local review directories.
export function combine(out,...folders){
 const picks=new Map()
 for(const folder of folders){
  check(folder)
  const lines=read(folder+'/selected-readings.mjs').split(/\r?\n/).filter(line=>line&&!line.startsWith('//'))
  if(lines.shift()!=='export const focus=new Map(['||lines.pop()!=='])'||!lines.length)throw Error('Invalid selection '+folder)
  for(const text of lines){
   if(!text.endsWith(','))throw Error('Invalid selection row')
   const row=JSON.parse(text.slice(0,-1))
   if(!Array.isArray(row)||row.length!==2||!Array.isArray(row[1])||row[1].length!==2)throw Error('Invalid selection schema')
   const [key,[mode,pin]]=row
   if(typeof key!=='string'||!/^en:.+\s.+/.test(key)||picks.has(key)||typeof pin!=='string'||!/^[a-f0-9]{32}$/.test(pin)||
      typeof mode!=='string'||!/^[a-z-]+=\d+(,[a-z-]+=\d+)*$/.test(mode))throw Error('Invalid or duplicate selection '+key)
   for(const token of mode.split(','))adjust('us4:',token)
   picks.set(key,[mode,pin])
  }
 }
 return saveSelection(out,picks)
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [src,out,round,...previous]=process.argv.slice(2)
 if(src==='combine')console.log(combine(out,round,...previous))
 else if(src==='select')console.log(exportSelected(out,round,previous))
 else console.log(plan(src,out,Number(round),...previous))
}
