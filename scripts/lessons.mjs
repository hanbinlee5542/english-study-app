// Build the approved bilingual practice library. No network or private input.
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {isDeepStrictEqual} from 'node:util'
import {readSeparable,includesExpression} from '../src/content/separableRules.ts'
import {readFrameEdits} from './frame-edits.ts'
import {reviewedEditions} from './review.ts'
import {release} from './content-version.mjs'
import {practiceReviews} from './inline-text.ts'
import {introPairs} from '../src/content/intro.ts'

const lines=async path=>(await readFile(path,'utf8')).split(/\r?\n/).filter(s=>s.trim()&&!s.startsWith('#'))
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
const actions=new Map()
const adjectives=new Map()
const readings=new Map()
for(const line of await lines('content/action-links.txt')){
 const [sense,ids]=line.split('|')
 assert(sense&&ids,'Invalid action assignment '+line)
 for(const id of ids.split(' ')){
  assert(!readings.has(id),'Repeated action assignment '+id)
  readings.set(id,sense)
 }
}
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
 return {en:base,third,past,pp,ing,k:dict,v:dict.slice(0,-1),어:present,은:done,을:future,면:when,는:active,려고:intent,었:prior,려면:intent.replace(/고$/,'면'),라고:intent.replace(/려고$/,'라고')}
}
function stateForms(en,ko){
 const [k,present,description,past,condition,prospective]=ko.split('~')
 assert(present&&description&&past&&condition&&prospective&&k.endsWith('다'),'Missing state form '+ko)
 return {en,k,article:/^[aeiou]/i.test(en)?'an':'a',v:k.slice(0,-1),어:present,요:present+(k.endsWith('이다')?'에요':'요'),은:description,었:past,면:condition,을:prospective}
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
const alternatives=new Set()
const curated=[]
const expressions=[]
const separable=readSeparable(await readFile('src/content/separable.txt','utf8'))
const matchPhrases=new Set()
const meanings=new Map()
let definition
for(const row of await lines('content/phrase-senses.txt')){
 if(row.startsWith('@')){
   const [phrase,ipa,context]=row.slice(1).split('|')
   assert(phrase&&ipa&&context&&!meanings.has(phrase),'Invalid phrase senses '+row)
   definition=[ipa,context,[]]
   meanings.set(phrase,definition)
 }else{
   const [grade,topic,ko,context,example,translation,tip,...extra]=row.split('|')
   assert(definition&&!extra.length&&/^[0-6]$/.test(grade)&&subjects.includes(topic),'Invalid phrase sense '+row)
   assert([ko,context,translation,tip].every(s=>/[가-힣]/.test(s))&&/^[A-Z].*[.!?]$/.test(example),'Incomplete phrase sense '+row)
   definition[2].push([+grade,topic,ko,context,example,translation,tip])
 }
}
const licenses={source:'Dayling',usage:'이 앱의 공용 연습 자료',review:'원본 선정 및 자동 형식 검사',release}
for(const path of ['featured','sentences','long']){
 for(const row of await lines('src/content/'+path+'.txt')){
  const fields=row.split('|')
  const [level,grade,topic,en]=fields
  const also=path==='sentences'?fields[6]:path==='featured'?fields[12]:''
  if(also)for(const v of also.split(','))if(v.trim())alternatives.add(key(v))
  const title=key(en)
  if(+level>1){
   assert(!reserve.has(title),'Duplicate phrase or sentence '+en)
   curated.push({level:+level,grade:+grade,topic})
  }
  reserve.add(title)
 }
}
for(const row of await lines('content/expressions.txt')){
 const [grade,topic,en,ko,example,translation,tip,forms='',...extra]=row.split('|')
 const variants=forms?forms.split(';'):[]
 const matches=[en,...variants].map(s=>s.toLowerCase().replaceAll('’',"'"))
 assert(extra.length===0&&/^[0-6]$/.test(grade)&&subjects.includes(topic)&&en&&ko&&example&&translation&&tip,'Invalid expression '+row)
 assert(!reserve.has(key(en))&&!alternatives.has(key(en)),'Duplicate expression '+en)
 assert([ko,translation,tip].every(s=>/[가-힣]/.test(s))&&/^[A-Z]/.test(example)&&/[.!?]$/.test(example),'Check example '+en)
 assert(includesExpression(en,matches,example,separable,ko.split('/')[0]),'Example missing expression '+en)
 for(const match of matches){
  assert(!matchPhrases.has(match)&&/^[a-z'-]+(?: [a-z'-]+)+$/.test(match),'Check expression form '+match)
  matchPhrases.add(match)
 }
 reserve.add(key(en))
 curated.push({level:2,grade:+grade,topic})
 const senses=meanings.get(en)
 if(senses){
  assert(senses[2].length,'No second sense '+en)
  for(const [, ,gloss, ,sentence] of senses[2])assert(includesExpression(en,matches,sentence,separable,gloss.split('/')[0]),'Check example '+sentence)
  meanings.delete(en)
 }
 expressions.push([+grade,topic,en,ko,example,translation,tip,variants,...(senses?[senses]:[])])
}
assert(!meanings.size,'Missing expressions '+[...meanings.keys()])
await groups('slots',([topic,kind,groups],[id,grade,en,ko,exception],file)=>{
 assert(!slots.has(id)&&/^[a-z0-9-]+$/.test(id)&&subjects.includes(topic)&&['noun','verb','place','adj','clause'].includes(kind),file+' '+id)
 assert(/^[0-6]$/.test(grade)&&en&&ko&&/[가-힣]/.test(ko),'Invalid slot '+id)
 const forms=kind==='verb'?verbForms(en,ko):kind==='adj'?stateForms(en,ko):{en,k:ko}
 if(kind==='adj')adjectives.set(id,en)
 if(kind==='verb'){
  const sense=readings.get(id)
  if(sense&&/^\d+$/.test(sense))assert(+sense>=1&&+sense<=en.split(' ').length,'Invalid phrase length '+id)
  actions.set(id,sense?[en,sense]:[en])
  readings.delete(id)
 }
 slots.set(id,{topic,grade:+grade,forms,exception:new Set(exception?.split(',')??[])})
 for(const group of groups.split(',')){
   if(!tags.has(group))tags.set(group,[])
   tags.get(group).push(id)
 }
})
assert(!readings.size,'Unknown action '+Array.from(readings.keys()))
const coverage=new Set()
const rows=[]
// Store shared noun phrases once so accepted alternatives can keep their own word senses.
const insertions=new Map()
let duplicates=0
const skipped=new Set()
const edits=readFrameEdits(await lines('content/frame-edits.txt'))
// A correction may change the conjugation of the same verb. Check it against
// the existing slot and retain the shared grammar for the original question.
const variants=new Map()
const explanations={}
for(const row of await lines('content/frame-variants.txt')){
 const [frame,slot,form,grammar,tip,...extra]=row.split('|')
 const name=frame+':'+slot
 assert(!variants.has(name)&&!extra.length&&actions.has(slot)&&['en','third','past','pp','ing'].includes(form),'Invalid verb correction '+name)
 assert(grammar&&tip&&/[가-힣]/.test(tip),'Missing correction note '+name)
 variants.set(name,{form,grammar,tip})
}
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
 const frame=[id,+level,grammar,tip]
 templates.set(id,frame)
 let used=0
 for(const slot of candidates){
  const value=slots.get(slot)
  if(value.exception.has(id)){skipped.add(slot+':'+id);continue}
  const render=source=>fill(source,value.forms)
  const original={en:render(en),ko:render(ko),literal:render(literal),alt:render(alt)}
  const copy=edits.apply(id,slot,original)
  const format=text=>+level===2?text:text.charAt(0).toUpperCase()+text.slice(1)
  const first=format(copy.en)
  const translation=copy.ko
  const chunks=first.split('~')
  const english=chunks.join(' ')
  if(actions.has(slot)||adjectives.has(slot)){
    // Count the words before the slot, even when the inserted expression has several words.
    const match=en.match(/\{(en|third|past|pp|ing)\}/)
    assert(match,'Missing slot '+id)
    const before=en.slice(0,match.index)
    const offset=before.trim()?before.trim().split(/[~\s]+/).filter(Boolean).length:0
    if(frame.length===4)frame.push(offset)
    assert.equal(frame[4],offset,'Inconsistent slot position '+id)
    const name=id+':'+slot
    const variant=variants.get(name)
    if(variant){
     assert(copy.en!==original.en&&variant.form!==match[1],'Unchanged verb correction '+name)
     const phrase=value.forms[variant.form].toLowerCase()
     const tail=english.split(' ').slice(offset).join(' ').toLowerCase().replace(/[.,?!;:]+$/,'')
     assert(tail===phrase||tail.startsWith(phrase+' '),'Incorrect corrected verb phrase '+name)
     explanations[name]=[edits.previous[name].length,variant.grammar,variant.tip]
     variants.delete(name)
    }
    assert.equal(english.split(' ')[offset].toLowerCase().replace(/[.,?!;:]+$/,''),value.forms[variant?.form??match[1]].split(' ')[0].toLowerCase(),'Incorrect slot position '+id+' '+slot)
  }
  const parts=copy.literal?copy.literal.split('~'):[]
  const expected=copy.alt?copy.alt.split(';').map(format):[]
  if(expected.length&&!actions.has(slot)&&!adjectives.has(slot))insertions.set(slot,value.forms.en)
  const label=id+' / '+slot
  assert(!/[{}]|  |\s~|~\s/.test(first+translation+parts.join('~')+expected.join(' ')),label+' unresolved template')
  assert(chunks.every(s=>s.length)&&(!parts.length||parts.length===chunks.length&&parts.every(s=>s.length)),label+' missing gloss')
  assert(+level<7||parts.length>=3,label+' needs chunks')
  assert(/^[A-Za-z]/.test(english)&&!/[가-힣]/.test(english)&&/[가-힣]/.test(translation),label)
  assert(+level===2||/[.?!]$/.test(english),label+' missing punctuation')
  assert(!/\ba (?:[aei]|o(?!ne\b)|u(?!ni|se|til|su))|\ban [bcdfgjklmpqrstvwxz]/i.test(english),label+' review indefinite article')
  if(+level>=7)assert(english.split(/\s+/).length>=(+level===7?12:18),label+' short for level')
  assert(expected.every(s=>s&&s!==english&&!/[가-힣{}~]/.test(s)&&(+level===2||/^[A-Z].+[.?!]$/.test(s))),label+' invalid alternative')
  if(reserve.has(key(english))||alternatives.has(key(english))){
    assert(copy===original,'Edited sentence duplicates another prompt '+id+' '+slot)
    if(process.argv.includes('--omitted'))console.log('Omitted',id,slot,english)
    duplicates++
    continue
  }
  reserve.add(key(english))
  for(const variant of expected)alternatives.add(key(variant))
  coverage.add(slot)
  rows.push([idx,slot,value.topic,Math.max(+grade,value.grade),first,translation,parts,expected])
  if(!examples.has(id))examples.set(id,[english,translation])
  used++
 }
 assert(used>0,'Frame has no unique examples '+id)
})
edits.check()
assert(!variants.size,'Unknown verb corrections '+[...variants.keys()])
for(const [slot,value] of slots)for(const id of value.exception)assert(skipped.has(slot+':'+id),'Unmatched exclusion '+slot+':'+id)
assert.equal(coverage.size,slots.size,'Unused entries '+[...slots.keys()].filter(word=>!coverage.has(word)).join(', '))
const frames=[...templates.values()]
const levels=Array(9).fill(0)
for(const row of rows)levels[frames[row[0]][1]]++
const metadata={version:1,explanations,previous:edits.previous,origin:'Dayling',slots:slots.size,frames:frames.length,insertions:Object.fromEntries(insertions),actions:Object.fromEntries(actions),adjectives:Object.fromEntries(adjectives),levels,...licenses}
const generated=rows.map(([n,,topic,grade])=>({level:frames[n][1],topic,grade}))
const publications=[]
for(const file of (await readdir('content/reviewed')).filter(name=>name.endsWith('.json')).sort()){
  publications.push(JSON.parse(await readFile('content/reviewed/'+file,'utf8')))
}
const corrections=JSON.parse(await readFile('content/lesson-edits.json','utf8'))
const {sources,items:edited,previous:issued}=reviewedEditions(publications,subjects,new Set([...reserve,...alternatives]),key,corrections)
// Validate additions last. They must not silently replace an issued drill.
const occupied=new Set([...reserve,...alternatives,...edited.flatMap(i=>[i.en,...i.alt??[]].map(key))])
for(const item of introPairs(await readFile('content/starter/intro.txt','utf8'))){
 assert(subjects.includes(item.topic),'Unknown introductory topic '+item.topic)
 for(const en of [item.en,...item.alt??[]]){
  assert(!occupied.has(key(en)),'Repeated introductory answer '+en)
  occupied.add(key(en))
 }
 curated.push(item)
}
metadata.previousLessons=issued
metadata.reviews=practiceReviews()
const overview=[...curated,...edited,...generated]
function totals(data){
 const counts=Array(7).fill(0),byGrade=Array(7).fill(0)
 for(const {level,grade} of data){counts[level-2]++;byGrade[grade]++}
 return {phrases:counts[0],sentences:data.length-counts[0],byLevel:counts,byGrade}
}
const summary={
 schema:1,...licenses,units:{situations:slots.size,patterns:frames.length},
 labels:{byLevel:['Lv.2','Lv.3','Lv.4','Lv.5','Lv.6','Lv.7','Lv.8'],byGrade:['Pre-A1','A1','A2','B1','B2','C1','C2']},
 selected:totals(curated),reviewed:{...totals(edited),sources},patternPractice:totals(generated),unique:totals(overview),
 byTopic:Object.fromEntries(subjects.map(topic=>[topic,totals(overview.filter(item=>item.topic===topic))]))
}
const buffer=gzipSync(JSON.stringify([metadata,frames,rows,expressions,edited]),{level:7})
await mkdir('public/data',{recursive:true})
const report='public/data/lessons.json'
const json=JSON.stringify(summary,null,2)+'\n'
if((await readFile(report,'utf8').catch(()=>''))!==json)await writeFile(report,json)
const target='public/data/lessons.bin'
const previous=await readFile(target).catch(()=>null)
if(!isDeepStrictEqual(buffer,previous))await writeFile(target,buffer)
console.log('Validated',slots.size,'situations ×',frames.length,'patterns →',rows.length,'items. Levels 2–8:',levels.slice(2).join('/'),'- omitted',duplicates,'duplicates. Size',Math.round(buffer.byteLength/1024),'KiB.')
console.log('Phrases:',summary.unique.phrases,'Sentences:',summary.unique.sentences,'including',summary.patternPractice.sentences,'pattern exercises')
if(process.argv.includes('--coverage'))for(const [topic,{byLevel,byGrade}] of Object.entries(summary.byTopic))console.log(topic,byLevel.join('/'),byGrade.join('/'))
if(process.argv.includes('--examples'))for(const [k,example] of examples)console.log(k,...example)
