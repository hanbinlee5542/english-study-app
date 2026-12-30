import {dictionaryIpa} from './american-ipa.mjs'
import { dictionary } from 'cmu-pronouncing-dictionary'
import { gzipSync } from 'node:zlib'
import { readdir,readFile,writeFile,mkdir } from 'node:fs/promises'
import {readAssignments,readContexts,readPhraseNotes} from '../src/content/readingRules.ts'
import {release} from './content-version.mjs'
import {parsePlacements,parseStarter} from '../src/content/starterRules.ts'

// Fail before writing the downloadable packs if contextual links are malformed.
readPhraseNotes(await readFile('src/content/phrase-notes.txt','utf8'))
for(const file of ['reading-cues.txt','in-context.txt'])readContexts(await readFile('src/content/'+file,'utf8'),true,file)
for(const file of ['pattern-cues.txt','slot-cues.txt']){
 readAssignments(await readFile('src/content/'+file,'utf8'),file)
}

async function writeChanged(path,text){
 const prior=await readFile(path,'utf8').catch(()=>null)
 if(prior!==text)await writeFile(path,text)
}
async function source(name){
 return (await readFile('content/'+name+'.txt','utf8')).split(/\r?\n/).filter(l=>l&&!l.startsWith('#'))
}
const corrections=new Map()
for(const row of await source('pronunciation')){
 const [head,sound,...extra]=row.split(' ')
 if(!head||!sound||extra.length||corrections.has(head)||!/[aeiouæɑɔəɚɛɝɪʊʌ]/u.test(sound))throw Error('Check pronunciation '+row)
 corrections.set(head,sound)
}
function pronunciation(word){
 if(corrections.has(word))return corrections.get(word)
 return dictionaryIpa(word)
}
const seen=new Map()
const samples=(await readFile('src/content/featured.txt','utf8')).split(/\r?\n/).filter(s=>s.startsWith('1|'))
for(const row of samples)seen.set(row.split('|')[3],'featured')
const terms=[],missing=[],duplicates=[]
const split=s=>s.split('/').filter(Boolean)
const union=(a,b)=>[...new Set([...split(a),...split(b)])].join('/')
function addSense(variants,level,topic,part,ko){
 const aliases=new Set(split(ko))
 const existing=variants.find(row=>split(row[3])[0]===split(ko)[0]||split(row[2]).includes(part)&&split(row[3]).some(meaning=>aliases.has(meaning)))
 if(existing){
  existing[0]=Math.min(existing[0],level).toString()
  existing[1]=union(existing[1],topic)
  existing[2]=union(existing[2],part)
  existing[3]=union(existing[3],ko)
 }else variants.push([level,topic,part,ko])
}
const index=new Map()
const topics=['일상','음식','여행','취미','학교','직장','감정','쇼핑','건강','자연','사회','기술']
const skills=Array(7).fill(0)
for(const file of (await readdir('content/words')).filter(f=>f.endsWith('.txt')).sort()){
 let level,topic,part
 for(const line of (await readFile('content/words/'+file,'utf8')).split(/\r?\n/)){
  if(!line||line.startsWith('#'))continue
  if(line.startsWith('@')){
    ;[level,topic,part]=line.slice(1).split(' ')
    if(!topics.includes(topic)||!part||!/^[0-6]$/.test(level))throw Error(file+' '+line)
    continue
  }
  for(const entry of line.split(';').map(v=>v.trim()).filter(Boolean)){
   const [word,...rest]=entry.split(' ')
   const ko=rest.join(' ').trim()
   if(!part||!/^[a-zA-Z]+(-[A-Za-z]+)*$/.test(word)||!/[가-힣]/.test(ko)||/[;|\t]/.test(ko))throw Error(file+' '+entry)
   const term=word.toLowerCase()
   if(seen.has(term))duplicates.push([word,file,seen.get(term)])
   if(seen.get(term)==='featured')continue
   if(!seen.has(term)){
    seen.set(term,file)
    index.set(term,{word,variants:[]})
   }
   addSense(index.get(term).variants,level,topic,part,ko)
  }
 }
}
// A reviewed homograph replaces automatically collected senses in full.
const specified=new Set()
const compactKorean=text=>text.normalize('NFKC').replace(/[~\s]/g,'')
const senseFiles=(await readdir('content')).filter(file=>/^senses(-[a-z-]+)?\.txt$/.test(file)).sort((a,b)=>a==='senses.txt'?-1:b==='senses.txt'?1:a.localeCompare(b))
const senseSources=await Promise.all(senseFiles.map(file=>source(file.slice(0,-4))))
for(const row of senseSources.flat()){
 const [term,grade,topic,part,ko,context,example,translation,ipa,spelling]=row.split('|')
 const entry=index.get(term)
 if(!entry||!split(topic).every(t=>topics.includes(t))||!part||!ko||!example||!translation||!context||!/^[0-6]$/.test(grade))throw Error('Check sense '+row)
 const hiddenAnswers=split(ko).map(compactKorean)
 if(hiddenAnswers.some(answer=>answer.length>1&&compactKorean(context).includes(answer)))throw Error('Context gives away the answer: '+term+' / '+context)
 if(!example.toLowerCase().includes(term))throw Error('Check example for '+term+' / '+example)
 if(!specified.has(term)){entry.variants=[];specified.add(term)}
 if(entry.variants.some(v=>split(v[3])[0]===split(ko)[0]))throw Error('Duplicate sense '+row)
 if(spelling&&spelling.toLowerCase()!==term)throw Error('Invalid casing '+row)
 entry.variants.push([grade,topic,part,ko,context,example,translation,ipa||'',...(spelling?[spelling]:[])])
}
// Examples attached to a single-meaning headword are separate from graded
// questions. A shared sentence counts once, even when it illustrates two words.
const examples=new Map(),pairs=new Set(),withExamples=new Set()
const rememberExample=(term,en,ko)=>{
 if(!en||!ko)throw Error('Missing translation for '+term)
 withExamples.add(term.toLowerCase())
 pairs.add(en.toLowerCase().trim()+'\t'+ko.trim())
}
for(const row of samples){
 const [,,,term,,,en,ko]=row.split('|')
 rememberExample(term,en,ko)
}
const usage=(await readFile('src/content/usage.txt','utf8')).split(/\r?\n/).filter(l=>l&&!l.startsWith('#'))
for(const row of usage){
 const [word,ref,context,en,ko,tip,related='',...extra]=row.split('|')
 const [part,meaning]=ref.split(':')
 const term=word.toLowerCase()
 const entry=index.get(term)
 const matches=entry?.variants.filter(s=>s[2]===part&&(!meaning||split(s[3])[0]===meaning))
 if(!entry||matches?.length!==1||extra.length||!context||!tip||!en||!ko)throw Error('Invalid usage target '+word+' '+ref)
 if(entry.variants.length>1){
  const target=matches[0]
  if(target[9])throw Error('Repeated usage '+term)
  target[4]=context
  target[5]=en
  target[6]=ko
  target[8]??=''
  target[9]=tip
  target[10]=related
 }else{
  if(examples.has(term))throw Error('Repeated usage '+term)
  examples.set(term,[en,ko,tip,related,context])
  rememberExample(term,en,ko)
 }
}
const dir='content/examples'
for(const file of (await readdir(dir)).filter(f=>f.endsWith('.txt')).sort()){
 for(const line of (await readFile(dir+'/'+file,'utf8')).split(/\r?\n/)){
  if(!line||line.startsWith('#'))continue
  const [refs,en,ko,tip='',related='',...extra]=line.split('|')
  if(extra.length||!/[a-z]/i.test(en??'')||!/[.!?]["']?$/.test(en??'')||!/[가-힣]/.test(ko??'')||line.includes('\t'))throw Error('Check example '+line)
  const tokens=new Set(en.toLowerCase().match(/[a-z]+(?:-[a-z]+)*/g))
  for(const [j,ref] of refs.toLowerCase().split(' ').entries()){
   const [term,word=term,...more]=ref.split(':')
   const entry=index.get(term)
   if(!entry||more.length||!tokens.has(word))throw Error('Check example reference '+ref+' / '+en)
   if(entry.variants.length>1||withExamples.has(term))throw Error('An example already exists for '+term+' / '+file)
   rememberExample(term,en,ko)
   // A usage tip or related phrase belongs only to the first named word.
   examples.set(term,[en,ko,...(j?[]:[tip,related])])
  }
 }
}
const starterBands=new Map()
const placements=parsePlacements(await readFile('content/starter/placement.txt','utf8'))
for(const [key,value] of parsePlacements(await readFile('content/starter/regraded.txt','utf8'),true)){
 placements.set(key,value)
}
const extraSenses=new Set(),extraWords=new Set()
const starterFiles=(await readdir('content/starter')).filter(f=>/^(new|extra)-[a-z0-9-]+\.txt$/.test(f)).sort((a,b)=>Number(a.startsWith('extra-'))-Number(b.startsWith('extra-'))||a.localeCompare(b,'en'))
for(const file of starterFiles){
 const rows=parseStarter(await readFile('content/starter/'+file,'utf8'))
 for(const r of rows){
  const term=r.en.toLowerCase()
  if(file.startsWith('extra-')){
   const key=term+'|'+r.ko
   if(!seen.has(term)||!r.context||extraSenses.has(key))throw Error('Unknown or duplicate extra sense '+key)
   extraSenses.add(key)
   extraWords.add(term)
   rememberExample(term,r.example,r.exampleKo)
   continue
  }
  if(seen.has(term))throw Error('New spelling already on file: '+term)
  const ipa=r.ipa||pronunciation(term)
  if(!ipa||!/([aeiuæɑɔəɚɛɝɪʊʌ])/.test(ipa))throw Error('Missing US reading '+term)
  seen.set(term,file)
  starterBands.set(term,r.band)
  index.set(term,{word:r.en,variants:[[String(r.grade),r.topic,r.pos,[r.ko,...r.meanings].join('/'),'','','',ipa]]})
  examples.set(term,[r.example,r.exampleKo,r.tip,'',r.context])
  rememberExample(term,r.example,r.exampleKo)
 }
}
for(const [term,{word,variants}] of index){
 const primaryGlosses=variants.map(s=>split(s[3])[0].replaceAll(' ',''))
 if(new Set(primaryGlosses).size!==variants.length)throw Error('Repeated meaning, review topic/part of speech for '+term)
 variants.sort((a,b)=>Number(a[0])-Number(b[0]))
 const [level,topic,part,ko,,, ,sound]=variants[0]
 const ipa=sound||pronunciation(term)
 // A lower-grade sense can have its own stress. The other senses still
 // inherit the headword pronunciation, even after sorting by grade.
 if(sound&&variants.some(v=>!v[7])){
  const base=pronunciation(term)
  if(!base)throw Error('Missing default pronunciation for '+term)
  for(const row of variants)if(!row[7])row[7]=base
 }
 if(!ipa)missing.push(term)
 for(const value of [ipa,...variants.map(row=>row[7]).filter(Boolean)]){
  if(value&&/ˈ.*ˈ/.test(value))throw Error('Check primary stress in content/pronunciation.txt or the sense: '+term+' / '+value)
 }
 const extra=variants.length>1||variants[0][4] ? JSON.stringify(variants):''
 for(const variant of variants)if(variant[5])rememberExample(term,variant[5],variant[6])
 terms.push([level,topic,part,word,ko,ipa,extra,...(examples.get(term)??[]),...(starterBands.has(term)?[starterBands.get(term)]:[])])
 const placed=placements.get('base-'+term+'|'+split(ko)[0])
 skills[placed?.grade??+level]++
}
const family=new Map()
for(const row of await source('families')){
 const [head,...forms]=row.toLowerCase().split(' ')
 if(!forms.length)throw Error('Empty inflection family '+head)
 for(const word of [head,...forms]){
  if(!seen.has(word))throw Error('Unknown family member '+word)
  if(family.has(word))throw Error('Conflicting families for '+word)
  family.set(word,head)
 }
}
for(const word of corrections.keys())if(!index.has(word))throw Error('Unknown pronunciation '+word)
const primaryGrade=new Map()
for(const word of seen.keys()){
 const id=family.get(word)??word
 const variant=index.get(word)?.variants[0]
 const record=variant?null:samples.find(s=>s.split('|')[3]===word)?.split('|')
 const gloss=variant?split(variant[3])[0]:record?.[4]
 const level=placements.get('base-'+word+'|'+gloss)?.grade??Number(variant?.[0]??record?.[1])
 if(!Number.isInteger(level)||level<0||level>6)throw Error('Missing level '+word)
 primaryGrade.set(id,Math.min(primaryGrade.get(id)??6,level))
}
const headwords=primaryGrade.size
const basic=[...primaryGrade.values()].filter(grade=>grade<=3).length
const byGrade=Array.from({length:7},(_,n)=>[...primaryGrade.values()].filter(g=>g===n).length)
const multi=[...index.values()].filter(i=>i.variants.length>1)
const extraExamples=(await readFile('src/content/featured-senses.txt','utf8')).split(/\r?\n/).filter(s=>s&&!s.startsWith('#'))
const extraTerms=new Set(extraExamples.map(line=>line.split('|')[0])).size
for(const row of extraExamples){
 const [term,,,,,,en,ko]=row.split('|')
 rememberExample(term,en,ko)
}
const contextual={words:multi.length+extraTerms,meanings:multi.reduce((n,item)=>n+item.variants.length,0)+extraTerms+extraExamples.length}
const originals=new Set([...multi.map(entry=>entry.word.toLowerCase()),...extraExamples.map(s=>s.split('|')[0])])
contextual.meanings+=extraSenses.size
for(const term of extraWords)if(!originals.has(term)){contextual.words++;contextual.meanings++}
const report={schema:1,version:release,source:'Dayling',usage:'이 앱의 공용 연습 자료',review:'원본 선정 및 자동 형식 검사',phonetics:'CMUdict + Dayling',spellings:seen.size,headwords,basic,byGrade,contextual,missingPhonetics:missing.length}
const uncovered=terms.filter(row=>!withExamples.has(row[3].toLowerCase()))
report.examples={spellings:withExamples.size,pairs:pairs.size,missingByGrade:skills.map((_,g)=>uncovered.filter(row=>+row[0]===g).length)}
console.log('Bilingual examples:',withExamples.size,'spellings /',pairs.size,'sentence pairs')
// List possible stress or vowel differences for editorial review. Alternative
// dictionary readings can be valid, so they never overwrite the selected IPA.
if(process.argv.includes('--pronunciations')){
 for(const [word,{variants}] of index){
  if(corrections.has(word)||variants.every(v=>v[7])||!Object.hasOwn(dictionary,word+'(2)'))continue
  const group=[dictionary[word]]
  for(let n=2;Object.hasOwn(dictionary,word+'('+n+')');n++)group.push(dictionary[word+'('+n+')'])
  const accent=new Set(group.map(raw=>raw.split(' ').filter(c=>/\d/.test(c)).map((c,i)=>c.endsWith('1')?i+':'+c:'').filter(Boolean).join('/')))
  if(accent.size<2)continue
  const candidates=group.map((_,i)=>pronunciation(i?word+'('+(i+1)+')':word))
  console.log([word,variants.map(v=>v[2]+' '+v[3]).join(' · '),...new Set(candidates)].join('\t'))
 }
}
if(process.argv.includes('--examples')){
 const g=process.argv[process.argv.indexOf('--examples')+1]
 console.log(uncovered.filter(row=>!g||row[0]===g).map(row=>row[3]+' '+row[4].split('/')[0]).join(';'))
}
console.log('Pre-A1 through B1, grouped:',basic)
console.log('Distinct spellings:',seen.size,'Consolidated lemmas:',headwords)
console.log('Grade counts for supplemental vocabulary:',skills.join('/'))
console.log('No CMU entry:',missing.length,missing.slice(0,55).join(' '))
if(duplicates.length){
 console.log('Consolidated headwords:',duplicates.length)
 if(process.argv.includes('--inspect'))console.log(duplicates.slice(0,40).map(([w,f,g])=>w+' '+f+' → '+g).join('\n'))
}
if(!process.argv.includes('--inspect')){
 await mkdir('public/data',{recursive:true})
 await writeChanged('public/data/lexicon.json',JSON.stringify(report,null,2)+'\n')
 const exported=terms.map(row=>row.join('\t').trimEnd()).join('\n')+'\n'
 await writeChanged('public/data/words.tsv',exported)
 const fallback=terms.find(row=>row[3]==='reality')
 if(!fallback||Number(fallback[0])!==3)throw Error('Missing B1 diagnostic fallback')
 await writeChanged('src/content/diagnostic.txt',fallback.join('\t').trimEnd()+'\n')
 const packed=gzipSync(exported,{level:7})
 const target='public/data/words.bin'
 const previous=await readFile(target).catch(()=>null)
 if(!previous||!packed.equals(previous))await writeFile(target,packed)
 const licenses=[]
 for (const mod of ['react','react-dom','lucide-react','@fontsource-variable/plus-jakarta-sans','ts-fsrs','idb','fflate','zod','@supabase/supabase-js','cmu-pronouncing-dictionary']){
   const root='node_modules/'+mod+'/'
   const file=(await readdir(root)).find(name=>/^licen[sc]e(\.\w+)?$/i.test(name))
   if(file)licenses.push(mod+'\n'+(await readFile(root+file,'utf8')).trim())
   else console.warn('Missing notice',mod)
 }
 await writeChanged('public/licenses/packages.txt',licenses.join('\n\n--------------------------------\n\n').replace(/[ \t]+$/gm,'')+'\n')
}
