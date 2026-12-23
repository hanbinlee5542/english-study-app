import { dictionary } from 'cmu-pronouncing-dictionary'
import { readdir,readFile,writeFile,mkdir } from 'node:fs/promises'
const phonemes={
 AA:'ɑ',AE:'æ',AH:'ʌ',AO:'ɔ',AW:'aʊ',AY:'aɪ',B:'b',CH:'tʃ',D:'d',DH:'ð',EH:'ɛ',ER:'ɝ',EY:'eɪ',F:'f',G:'ɡ',HH:'h',IH:'ɪ',IY:'i',JH:'dʒ',K:'k',L:'l',M:'m',N:'n',NG:'ŋ',OW:'oʊ',OY:'ɔɪ',P:'p',R:'ɹ',S:'s',SH:'ʃ',T:'t',TH:'θ',UH:'ʊ',UW:'u',V:'v',W:'w',Y:'j',Z:'z',ZH:'ʒ',AH0:'ə',ER0:'ɚ'
}
async function source(name){
 return (await readFile('content/'+name+'.txt','utf8')).split(/\r?\n/).filter(l=>l&&!l.startsWith('#'))
}
const corrections=new Map((await source('pronunciation')).map(row=>row.split(' ')))
function pronunciation(word){
 if(corrections.has(word))return corrections.get(word)
 const sound=Object.hasOwn(dictionary,word)&&dictionary[word]
 if(!sound)return ''
 const chunks=sound.split(' ')
 const syllables=chunks.filter(c=>/\d/.test(c)).length
 const allowedOnset=new Set(['S P R','S K R','S T R','S P L','S K W','S K L','B R','B L','T R','D R','P R','P L','F R','F L','G R','G L','K R','K L','K W','T W','T Y','M Y','D Y','F Y','G Y','V Y','S K','S M','S N','S P','S T','S L','S W','TH R','SH R'])
 const output=[]
 let previous=-1
 for(const [idx,p] of chunks.entries()){
  if(syllables>1&&/[12]/.test(p)){
   const start=previous+1
   let onset=idx
   if(start===0)onset=0
   else if(idx>start&&chunks[idx-1]!=='NG'){
    onset--
    for(let len=2;len<=3&&idx-len>=start;len++)if(allowedOnset.has(chunks.slice(idx-len,idx).join(' ')))onset=idx-len
   }
   output[onset]=(p.endsWith('1')?'ˈ':'ˌ')+(output[onset]??'')
  }
  const ipa=phonemes[p]||phonemes[p.replace(/\d/,'')]
  if(!ipa)return ''
  if(/\d/.test(p))previous=idx
  output[idx]=(output[idx]??'')+ipa
 }
 return output.join('')
}
const seen=new Map()
const samples=(await readFile('src/content/featured.txt','utf8')).split(/\r?\n/).filter(s=>s.startsWith('1|'))
for(const row of samples)seen.set(row.split('|')[3],'featured')
const terms=[],missing=[],duplicates=[]
const split=s=>s.split('/').filter(Boolean)
const union=(a,b)=>[...new Set([...split(a),...split(b)])].join('/')
function addSense(variants,level,topic,part,ko){
 const aliases=new Set(split(ko))
 const existing=variants.find(row=>row[2]===part&&split(row[3]).some(meaning=>aliases.has(meaning)))
 if(existing){
  existing[0]=Math.min(existing[0],level).toString()
  existing[1]=union(existing[1],topic)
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
for(const row of await source('senses')){
 const [term,grade,topic,part,ko,context,example,translation,ipa]=row.split('|')
 const entry=index.get(term)
 if(!entry||!split(topic).every(t=>topics.includes(t))||!part||!ko||!example||!translation||!context||!/^[0-6]$/.test(grade))throw Error('Check sense '+row)
 if(!specified.has(term)){entry.variants=[];specified.add(term)}
 if(entry.variants.some(v=>split(v[3])[0]===split(ko)[0]))throw Error('Duplicate sense '+row)
 entry.variants.push([grade,topic,part,ko,context,example,translation,ipa||''])
}
for(const [term,{word,variants}] of index){
 variants.sort((a,b)=>Number(a[0])-Number(b[0]))
 const [level,topic,part,ko,,, ,sound]=variants[0]
 const ipa=sound||pronunciation(term)
 if(!ipa)missing.push(term)
 const extra=variants.length>1||variants[0][4] ? JSON.stringify(variants):''
 terms.push([level,topic,part,word,ko,ipa,extra])
 skills[+level]++
}
console.log('Headwords:',seen.size,'(',samples.length,'featured included). Grade bins:',skills.join('/'))
console.log('No CMU entry:',missing.length,missing.slice(0,55).join(' '))
if(duplicates.length){
 console.log('Consolidated headwords:',duplicates.length)
 if(process.argv.includes('--inspect'))console.log(duplicates.slice(0,40).map(([w,f,g])=>w+' '+f+' → '+g).join('\n'))
}
if(!process.argv.includes('--inspect')){
 await mkdir('public/data',{recursive:true})
 await writeFile('public/data/words.tsv',terms.map(row=>row.join('\t').trimEnd()).join('\n')+'\n')
 const licenses=[]
 for (const mod of ['react','react-dom','lucide-react','@fontsource-variable/plus-jakarta-sans','ts-fsrs','idb','fflate','zod','@supabase/supabase-js','cmu-pronouncing-dictionary']){
   const root='node_modules/'+mod+'/'
   const file=(await readdir(root)).find(name=>/^licen[sc]e(\.\w+)?$/i.test(name))
   if(file)licenses.push(mod+'\n'+(await readFile(root+file,'utf8')).trim())
   else console.warn('Missing notice',mod)
 }
 await writeFile('public/licenses/packages.txt',licenses.join('\n\n--------------------------------\n\n').replace(/[ \t]+$/gm,'')+'\n')
}
