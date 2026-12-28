// Fast authoring check. The full app snapshot and linked receipts remain mandatory.
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {parseStarter} from '../../src/content/starterRules.ts'
import {dictionaryIpa} from '../american-ipa.mjs'
import {resolve} from 'node:path'
const [baseline,out]=process.argv.slice(2)
if(!baseline||!out||!/^\.local\/[\w/-]+$/.test(out))
 throw Error('Use node scripts/batch/inspect-starter.mjs <before/catalog.json> .local/<draft>')
const read=file=>readFileSync(file,'utf8')
const byWord=new Map(), prompts=new Map(),pairs=new Set(), contexts=new Set()
const normalize=s=>s.normalize('NFKC').replace(/[\s~]/g,'')
const key=row=>row.en.toLowerCase()
function record(row){
 const k=key(row)
 if(!byWord.has(k))byWord.set(k,[])
 byWord.get(k).push(row)
 const p=normalize(row.prompt??row.ko)
 if(!prompts.has(p))prompts.set(p,new Set())
 prompts.get(p).add(k)
 if(row.example)pairs.add(row.example.trim().toLowerCase())
 if(row.context)contexts.add(k+'|'+row.context)
}
for(const row of JSON.parse(read(baseline)).rows)if(row.level<=2)record(row)
const folder='content/starter/', files=readdirSync(folder).filter(f=>/^(new|extra)-[\w-]+\.txt$/.test(f)).sort((a,b)=>Number(a.startsWith('extra-'))-Number(b.startsWith('extra-'))||a.localeCompare(b,'en'))
const counts={},issues=[],review=[],drafts=[],words=new Set()
const placed=[0,0,0,0]
for(const file of files){
 const extra=file.startsWith('extra-')
 for(const row of parseStarter(read(folder+file))){
  const {grade,ko,meanings,context,ipa,example,tip,exampleKo}=row
  const k=key(row),id='base-'+k+'|'+ko, defs=[ko,...meanings].map(normalize), prev=byWord.get(k)??[]
  const hit=info=>issues.push({file,id,info}),note=info=>review.push({file,id,info})
  const texts=new Set(prev.flatMap(i=>[i.ko,...i.meanings]).map(normalize))
  if(extra&&!words.has(k)&&!prev.some(i=>i.iid==='base-'+k&&i.level===1))hit('missing headword')
  if(!extra&&(prev.some(i=>i.level===1)||words.has(k)))hit('repeated spelling')
  if(!extra&&!ipa&&!dictionaryIpa(k))hit('missing IPA')
  if((ipa||!extra)&&/ˈ.*ˈ/.test(ipa||dictionaryIpa(k)))hit('multiple primary stresses')
  if(ipa&&!/[aeiouæɑɔəɚɛɝɪʊʌ]/u.test(ipa))hit('no vowel in reading')
  if(defs.some(d=>texts.has(d))||new Set(defs).size<defs.length)hit('repeated gloss')
  if(extra&&(!context||contexts.has(k+'|'+context)))hit('invalid context')
  if(context&&defs.some(d=>d.length>1&&normalize(context).includes(d)))note('answer in context')
  if(!example.toLowerCase().match(/[a-z]+(?:-[a-z]+)*/g)?.includes(k))note('check inflection')
  if(pairs.has(example.toLowerCase()))note('shared example')
  const same=prompts.get(normalize(ko))
  if(same?.size)note('prompt also used for '+[...same].join('/'))
  if(!/[.!?]$/.test(tip)||!/[.!?]$/.test(exampleKo))note('punctuation')
  if(!extra)words.add(k)
  counts[file]=(counts[file]??0)+1
  placed[grade]++
  drafts.push({file,id,...row})
  record({...row,level:1})
 }
}
const summary={placed,counts,spellings:words.size,issues:issues.length,review:review.length}
mkdirSync(out,{recursive:true})
writeFileSync(resolve(out,'drafts.json'),JSON.stringify({summary,issues,review,drafts}))
console.log(JSON.stringify(summary))
for(const i of issues.slice(0,10))console.error(i.file,i.id,i.info)
if(issues.length)process.exitCode=1
