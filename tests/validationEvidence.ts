import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {type Item} from '../src/domain/model'
import {type Receipt,unitKey,contentStamp,materialState} from '../src/domain/validation'
import {grammarFor,grammarIndex} from '../src/content/grammar'
import {pictureData} from '../src/content/scenes'
import {notation,sentenceReading,wordLinks} from '../src/content/reading'

// A shared grammar entry, picture caption or reading rule can change while
// the actual prompt stays the same. Bind the visible result to this review.
// Projecting old grade labels is only used to identify why evidence changed.
// The release check always uses the actual current links and content stamp.
type Projection={stamp:string,grade:(i:Item)=>number}
export function evidenceFields(item:Item,reference?:Projection){
 const scene=pictureData(item.picture)
 const topic=grammarFor(item)
 const manual=topic?grammarIndex.get(topic):undefined
 const row=(i:Item)=>[i.id,i.en,i.ko,i.pos,reference?reference.grade(i):i.grade]
 const links=(en:string,main:boolean)=>{
  const reading=main?{links:wordLinks(item),notes:notation(en)}:sentenceReading(item,en)
  return [en,reading.notes,reading.links.map(v=>[
   v.token,v.grammar,v.usage?.gloss,row(v.item),v.choices?.map(row)
  ])]
 }
 const readings=[item.level===1?null:links(item.en,true),
  ...[item.example,...item.level===1?[]:item.alt??[],...scene?.examples??[]].flatMap(s=>s?[links(s,false)]:[])]
 return [reference?.stamp??contentStamp(item),topic,manual,scene,readings]
}
export function evidenceStamp(item:Item,reference?:Projection){
 const value=evidenceFields(item,reference)
 return createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0,16)
}

export function checkEvidence(items:Item[],receipts:Map<string,Receipt>,report:boolean){
 const expected=new Map<string,Map<string,string>>()
 const actual=new Map<string,string[]>()
 const errors:string[]=[]
 if(report)mkdirSync('.local/validation',{recursive:true})
 for(const item of items){
  const key=unitKey(item)
  const receipt=receipts.get(key)
  if(!receipt||receipt.reason||materialState(item,receipts)!=='verified')continue
  const {batch}=receipt
  if(!expected.has(batch)){
   const records=new Map<string,string>()
   let source=''
   try{source=readFileSync('content/evidence/'+batch+'.txt','utf8')}
   catch{errors.push(batch+' · 검증 근거 누락')}
   for(const line of source.split(/\r?\n/)){
    if(!line)continue
    const index=line.lastIndexOf('|')
    const id=line.slice(0,index)
    if(records.has(id))errors.push(batch+' · 검증 근거 중복 '+id)
    records.set(id,line.slice(index+1))
   }
   expected.set(batch,records)
   actual.set(batch,[])
  }
  const matched=expected.get(batch)!
  const stamp=evidenceStamp(item)
  actual.get(batch)!.push(key+'|'+stamp)
  if(matched.get(key)!==stamp)errors.push(key)
  matched.delete(key)
 }
 for(const [batch,records] of expected){
  for(const key of records.keys())errors.push(batch+' · 남아 있는 기록 '+key)
  if(report)writeFileSync('.local/validation/'+batch+'.txt',actual.get(batch)!.join('\n')+'\n')
 }
 return errors
}
// Keep historical identifiers and examples even when two records teach
// the same answer. Count each answer once, at its first vocabulary grade.
export function countUnique(items:Item[]){
 const normal=(v:string)=>v.toLowerCase().replace(/[’‘]/g,"'").replace(/[ ,?!~.·()…]/g,'')
 const byMeaning=new Map<string,Item>()
 const aliases=new Map<string,string>()
 for(const i of [...items].sort((a,b)=>a.grade-b.grade)){
  const answers=i.level===1?[i.ko,...i.meanings??[]]:[i.ko]
  const group=JSON.stringify([normal(i.en),i.level===1?i.pos:null,...new Set(answers.map(normal).sort())])
  const first=byMeaning.get(group)
  if(first)aliases.set(unitKey(i),unitKey(first))
  else byMeaning.set(group,i)
 }
 return aliases
}
