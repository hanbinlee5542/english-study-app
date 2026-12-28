import {createHash} from 'node:crypto'

// Only connected US clips reach this step. Secondary stress can prevent a
// weak vowel (or /v/) from disappearing. Never infer an alternative spelling.
// Apply to entire IPA tokens only. Repeated or inflected words need review.
const targets = {
 // Keep both the lexical and phonetic neighbors in the recipe. A weak
 // infinitive after "want" is often heard as part of the preceding word.
 'want-to':['ˈwɑnt tə','ˈwɑnt ˌtə','ˈwɑntt tə','ˈwɑnt ˌtu'],
 'what-it':['ˈwʌt ɪt','ˈwʌtɪt','ˈwʌtt ɪt'],
 'were-link':['wɚ','ˈwɚ','wɝ','ˌwɚ'],
 on:['ɑn','ˈɑn','ˌɑn','ˈɔn'],
 our:['aʊɚ','ˈaʊɚ','ˌaʊɚ'],
 were:['wɚ','ˌwɝ','ˈwɝ'],
 email:['iˈmeɪl','ˈiˌmeɪl','ˈi ˌmeɪl'],
 vase:['ˈveɪs','ˈvveɪs'],
 in:['ɪn','ˌɪn','ˈɪn'],
 at:['æt','ˌæt','ˈæt'],
 an:['ən','ˌæn','ˈæn'],
 'vowel-the':['ði','ðə'],
 'past-spent':['ˈspɛnt','ˈspɛntt'],
 'past-missed':['ˈmɪst','ˈmɪstt'],
 'past-discussed':['dɪˈskʌst','dɪˈskʌstt'],
 'past-checked':['ˈtʃɛkt','ˈtʃɛktt'],
}
export function adjust(recipe,options){
 if(!recipe.startsWith('us4:'))throw Error('Connected speech only')
 const chunks=recipe.slice(4).split(' ')
 for(const option of options.split(',')){
  const [name,n]=option.split('='),rule=targets[name]
  if(!rule||!Number(n)||!rule[n]||option!==name+'='+n)throw Error('Unknown choice '+option)
  const width=rule[0].split(' ').length
  const phrase=i=>chunks.slice(i,i+width).join(' ')
  const at=chunks.flatMap((_,i)=>phrase(i).replace(/[.?,!:]+$/u,'')===rule[0]?[i]:[])
  if(at.length!==1)return null
  const i=at[0]
  chunks.splice(i,width,rule[n]+phrase(i).slice(rule[0].length))
 }
 return 'us4:'+chunks.join(' ')
}

export function readingStamp(key,source,modified){
 return createHash('sha256').update(JSON.stringify([key,source,modified])).digest('hex').slice(0,32)
}

export function matchedReading(rules,key,source){
 const record=rules.get(key)
 if(!record||!source.startsWith('us4:'))return source
 const [mode,pin]=record
 const output=adjust(source,mode)
 return output&&readingStamp(key,source,output)===pin?output:source
}

export function connectedAlternatives(entry){
 if(!entry.recipe.startsWith('us4:')||!entry.id.startsWith('en:'))return []
 const source=entry.id.slice(3).toLowerCase()
 const reported=entry.diff.flat()
 const trials=[]
 for(const [name,text,pattern] of [
  ['what-it',/\bwhat it\b/g,([a,b])=>a==='what'&&b==='would'],
  ['want-to',/\bwant to\b/g,([a])=>a==='want to'],
  ['were-link',/\bwere\b/g,([a,b])=>a==='were'&&b==="we're"],
 ]){
  if(source.match(text)?.length!==1||!reported.some(pattern))continue
  for(let n=1;n<targets[name].length;n++){
   const mode=name+'='+n
   if(adjust(entry.recipe,mode))trials.push(mode)
  }
 }
 return trials
}

export function alternatives(entry){
 if(!entry.recipe.startsWith('us4:')||!entry.id.startsWith('en:'))return []
 const errors=new Set(entry.diff.flat().flatMap(([from])=>from.split(' ')))
 const words=entry.id.toLowerCase().slice(3).match(/[a-zé]+(?:'[a-z]+)*/g)??[]
 const selected=[]
 for(const w of ['on','our','were','email','vase','in','at','spent','missed','checked','discussed']){
  if(!errors.has(w)||words.filter(x=>x===w).length!==1)continue
  const opt=['spent','missed','checked','discussed'].includes(w)?'past-'+w:w
  if(adjust(entry.recipe,opt+'=1'))selected.push(opt)
 }
 if(!selected.length)return []
 if(errors.has('spent')&&words.includes('an')&&adjust(entry.recipe,'an=1'))selected.unshift('an')
 if(errors.has('vase')&&words.includes('on')&&!selected.includes('on')&&adjust(entry.recipe,'on=1'))selected.push('on')
 const candidate=selected.slice(0,3)
 const out=[candidate.map(w=>w+'=1').join(',')]
 if(candidate.length>1)out.push(...candidate.map(w=>w+'=1'))
 for(const n of [2,3]){
  if(candidate.some(w=>targets[w][n]))out.push(candidate.map(w=>w+'='+(targets[w][n]?n:1)).join(','))
 }
 if(errors.has('email')&&adjust(entry.recipe,'vowel-the=1'))out.push('email=1,vowel-the=1')
 return [...new Set(out)]
}
