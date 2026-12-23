// Build the approved bilingual practice library. No network or private input.
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {isDeepStrictEqual} from 'node:util'

const lines=async path=>(await readFile(path,'utf8')).split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'))
const groups=async (name,handle)=>{
 for(const file of (await readdir('content/'+name)).filter(v=>v.endsWith('.txt')).sort()){
  let header
  for(const row of await lines('content/'+name+'/'+file)){
   if(row.startsWith('@')){header=row.slice(1).split('|');continue}
   assert(header,'Missing header '+row)
   const parts=row.split('|')
   assert(name==='frames'?header.length===1&&parts.length>=7&&parts.length<=9:header.length===3&&parts.length>=4&&parts.length<=5,file+' '+row)
   handle(header,parts,file)
  }
 }
}
const particles={을:['을','를'],이:['이','가'],은:['은','는'],과:['과','와'],으로:['으로','로'],이에요:['이에요','예요'],이라면:['이라면','라면'],이라고:['이라고','라고'],이나:['이나','나'],이랑:['이랑','랑'],이었:['이었','였']}
function marked(noun,particle){
 const last=noun.charCodeAt(noun.length-1)-0xac00
 assert(last>=0&&last<11172&&particle in particles,'Invalid particle '+noun+' '+particle)
 const coda=last%28
 const hasFinal=coda!==0&&!(particle==='으로'&&coda===8)
 return noun+particles[particle][Number(!hasFinal)]
}
const tags=new Map()
const slots=new Map()
const templates=new Map()
const subjects=['일상','음식','여행','취미','학교','직장','감정','쇼핑','건강','자연','사회','기술']
const koVerbs=(await lines('content/verb-ko.txt')).map(l=>l.split(' ')).sort((a,b)=>b[0].length-a[0].length)
const enVerbs=new Map((await lines('content/verb-en.txt')).map(l=>[l.split(' ')[0],l.split(' ')]))
function verbForms(en,ko){
 const [verb,...rest]=en.split(' ')
 const forms=enVerbs.get(verb)
 assert(forms?.length===5,'Missing English verb '+verb)
 const [base,third,past,pp,ing]=forms.map(v=>[v,...rest].join(' '))
 const k=koVerbs.find(([stem])=>ko.endsWith(stem))
 assert(k?.length===8,'Missing Korean verb '+ko)
 const [dict,present,done,future,when,active,intent,prior]=k.map(w=>ko.slice(0,-k[0].length)+w)
 return {en:base,third,past,pp,ing,k:dict,v:dict.slice(0,-1),어:present,은:done,을:future,면:when,는:active,려고:intent,었:prior}
}
function fill(template,values){
 return template.replace(/\{([^}]+)\}/g,(_,token)=>{
   const [slot,particle]=token.split(':')
   assert(Object.hasOwn(values,slot),'Unknown placeholder '+slot+' in '+template)
   return particle?marked(values[slot],particle):values[slot]
 })
}
const key=s=>s.toLowerCase().replaceAll('’',"'").replace(/[^a-z0-9가-힣é]/g,'')
const reserve=new Set()
for(const path of ['featured','sentences','long']){
 for(const row of await lines('src/content/'+path+'.txt'))reserve.add(key(row.split('|')[3]))
}
await groups('slots',([topic,kind,groups],[id,grade,en,ko,exception],file)=>{
 assert(!slots.has(id)&&/^[a-z0-9-]+$/.test(id)&&subjects.includes(topic)&&['noun','verb','place','adj','clause'].includes(kind),file+' '+id)
 assert(/^[0-6]$/.test(grade)&&en&&ko&&/[가-힣]/.test(ko),'Invalid slot '+id)
 const forms=kind==='verb'?verbForms(en,ko):{en,k:ko}
 slots.set(id,{topic,grade:+grade,forms,exception:new Set(exception?.split(',')??[])})
 for(const group of groups.split(',')){
   if(!tags.has(group))tags.set(group,[])
   tags.get(group).push(id)
 }
})
const coverage=new Set()
const rows=[]
let duplicates=0
const skipped=new Set()
const examples=new Map()
await groups('frames',([groups],[id,level,grade,grammar,en,ko,tip,literal='',alt=''],file)=>{
 assert(!templates.has(id)&&/^[a-z0-9-]+$/.test(id)&&/^[2-8]$/.test(level)&&/^[0-6]$/.test(grade),file+' '+id)
 assert(grammar&&tip&&en&&ko&&en.includes('{')&&ko.includes('{'),'Incomplete frame '+id)
 const candidates=new Set()
 for(const tag of groups.split(',')){
  assert(tags.has(tag),'Invalid group '+tag)
  for(const slot of tags.get(tag))candidates.add(slot)
 }
 const idx=templates.size
 templates.set(id,[id,+level,grammar,tip])
 let used=0
 for(const slot of candidates){
  const value=slots.get(slot)
  if(value.exception.has(id)){skipped.add(slot+':'+id);continue}
  const render=source=>fill(source,value.forms)
  const sentence=render(en)
  const first=+level===2?sentence:sentence[0].toUpperCase()+sentence.slice(1)
  const translation=render(ko)
  const chunks=first.split('~')
  const english=chunks.join(' ')
  const parts=literal?render(literal).split('~'):[]
  const expected=alt?alt.split(';').map(render):[]
  const label=id+' / '+slot
  assert(!/[{}]|  |\s~|~\s/.test(first+translation+parts.join('~')+expected.join(' ')),label+' unresolved template')
  assert(chunks.every(s=>s.length)&&(!parts.length||parts.length===chunks.length&&parts.every(s=>s.length)),label+' missing gloss')
  assert(+level<7||parts.length>=3,label+' needs chunks')
  assert(/^[A-Za-z]/.test(english)&&!/[가-힣]/.test(english)&&/[가-힣]/.test(translation),label)
  assert(+level===2||/[.?!]$/.test(english),label+' missing punctuation')
  assert(expected.every(s=>s!==english&&!/[가-힣]/.test(s)),label+' invalid alternative')
  if(reserve.has(key(english))){duplicates++;continue}
  reserve.add(key(english))
  coverage.add(slot)
  rows.push([idx,slot,value.topic,Math.max(+grade,value.grade),first,translation,parts,expected])
  if(!examples.has(id))examples.set(id,[english,translation])
  used++
 }
 assert(used>0,'Frame has no unique examples '+id)
})
for(const [slot,value] of slots)for(const id of value.exception)assert(skipped.has(slot+':'+id),'Unmatched exclusion '+slot+':'+id)
assert.equal(coverage.size,slots.size,'Unused entries '+[...slots.keys()].filter(word=>!coverage.has(word)).join(', '))
const frames=[...templates.values()]
const levels=Array(9).fill(0)
for(const row of rows)levels[frames[row[0]][1]]++
const metadata={version:1,origin:'Dayling',slots:slots.size,frames:frames.length,levels}
const buffer=gzipSync(JSON.stringify([metadata,frames,rows]),{level:7})
await mkdir('public/data',{recursive:true})
const target='public/data/lessons.bin'
const previous=await readFile(target).catch(()=>null)
if(!isDeepStrictEqual(buffer,previous))await writeFile(target,buffer)
console.log('Validated',slots.size,'situations ×',frames.length,'patterns →',rows.length,'items. Levels 2–8:',levels.slice(2).join('/'),'- omitted',duplicates,'duplicates. Size',Math.round(buffer.byteLength/1024),'KiB.')
if(process.argv.includes('--examples'))for(const [k,example] of examples)console.log(k,...example)
