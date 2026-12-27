import {pictureData,type Description} from '../content/scenes'
import {standardSpelling} from '../content/spelling'
import {standardizedNumbers,numericUnits,quantitiesDiffer} from './quantities'
import type { Item, Question, Task, Attempt } from './model'

import {withdrawnAnswer} from './editions'
import {matchingHomophone} from './catalog'
import {blankAnswers} from './blank'
import {spellingAnswers} from './p02'
import { asWords, normalize } from './normalize'
export { asWords, normalize, tidy, contractions } from './normalize'

export function solutions(item:Item,q:Question){
 const isMeaning=['meaning','listen','choice'].includes(q.type)
 if(isMeaning)return [item.ko,...(item.meanings??[])]
 if(q.type==='spelling')return spellingAnswers(item)
 if(q.type==='blank')return blankAnswers(item,q)
 if(q.type==='describe')return [...new Set([item.en,...(item.alt??[]),...(pictureData(item.picture)?.examples??[])])]
 return [item.en,...(item.alt??[])]
}
function sentenceKey(text:string){
 return standardizedNumbers(standardSpelling(normalize(text)))
}
// Keep the learner's own answer visible when another registered sentence was
// accepted. A contraction or a numeric spelling of the main answer stays primary.
export function matchedAlternative(item:Item,q:Question,value:string){
 if(item.level<3||!item.alt?.length||!['write','dictate','speak','repeat'].includes(q.type))return -1
 // Called only after a successful attempt. The learner may have changed
 // strictness since submitting the saved session.
 const typed=sentenceKey(value)
 if(!typed||sentenceKey(item.en)===typed)return -1
 const exact=item.alt.indexOf(value)
 return exact>=0?exact:item.alt.findIndex(s=>sentenceKey(s)===typed)
}
export function descriptionExamples(item:Item,answer:string){
 const model=sentenceKey(item.en),submitted=sentenceKey(answer)
 const others=new Map<string,Description>()
 let translation:string|undefined
 for(const entry of pictureData(item.picture)?.descriptions??[]){
  const key=sentenceKey(entry[0])
  if(key===model)continue
  if(key===submitted){
   if(!translation||normalize(answer)===normalize(entry[0]))translation=entry[1]
  }else if(!others.has(key))others.set(key,entry)
 }
 return {translation,alternatives:[...others.values()]}
}
export function imageConcepts(item:Item,answer:string){
 const concepts=pictureData(item.picture)?.concepts??item.keywords?.map(word=>[word])??[]
 const tokens=' '+standardSpelling(normalize(answer)).replace(/[^a-z0-9é:'-]+/g,' ').trim()+' '
 return concepts.map(group=>({label:group[0],found:group.find(term=>tokens.includes(' '+standardSpelling(normalize(term))+' '))}))
}
export const isOpen=(type:Task)=>['describe','write','speak','meaning'].includes(type)

export function semanticDifference(value:string,target:string){
 const a=sentenceKey(value),b=sentenceKey(target)
 const negative=/\b(no|not|never|cannot|nothing|nobody|none|neither|nowhere|without)\b/
 const positive=(s:string)=>s.replace(/\b(?:do|does|did) not\b/g,'').replace(/\bcannot\b/g,'can').replace(/\b(?:never|not|no)\b/g,'').replace(/\s+/g,' ').trim()
 if(negative.test(a)!==negative.test(b)&&positive(a)===positive(b))return 'negative'
 if(quantitiesDiffer(a,b))return 'number'
}
export function strictFor(type:Task,enabled:boolean){
 return enabled&&!['choice','listen','order','speak','repeat','meaning'].includes(type)
}
export function check(item:Item,q:Question,value:string,strict=false,bank?:Item[]):Attempt['result']{
 const answers=solutions(item,q)
 const exact=strictFor(q.type,strict)
 const speech=q.type==='repeat'||q.type==='speak'
 const expression=!exact&&item.level>1&&(q.type==='spelling'&&item.level===2||
  ['write','repeat','speak','dictate','describe','blank'].includes(q.type))
 const norm=(v:string)=>{
  if(q.type==='meaning'){
   const compact=normalize(v).replaceAll(' ','')
   // ~ marks a placeholder in dictionary entries such as "~인 것 같다".
   return item.level<=2?compact.replace(/(?<!\d)[~∼](?!\d)/g,''):compact
  }
  if(expression&&item.level>=3&&q.type!=='blank')return sentenceKey(v)
  const text=normalize(v,exact)
  if(speech&&item.level<=2)return standardizedNumbers(standardSpelling(text))
  return expression?standardSpelling(text):text
 }
 const actual=norm(value)
 if(actual&&answers.some(a=>norm(a)===actual))return 'correct'
 // Voice recognition can spell "sea" as "see", or "too" as "2".
 // Neither the speaker's intended meaning nor a pronunciation score follows from that.
 if(speech&&bank&&matchingHomophone(item,bank,value,true))return 'self'
 if(q.type==='describe') return 'self'
 if(q.type==='meaning'){
  if(withdrawnAnswer(item,v=>norm(v)===actual))return 'wrong'
  // For an ordinal, a bare quantity and a different date are clear
  // mismatches. Leave unlisted Korean paraphrases for self assessment.
  const number=item.level===1&&/^(\d+)(일|번째|째|위)?$/.exec(actual)
  if(number){
   const ordinal=answers.map(norm).find(a=>/^\d+번째$/.test(a))
   if(ordinal&&(!number[2]||Number(number[1])!==Number(ordinal.slice(0,-2))))return 'wrong'
  }
  if(item.senses?.some(s=>s.ko!==item.ko&&[s.ko,...s.meanings].some(v=>norm(v)===norm(value))))return 'wrong'
  return 'self'
 }
 if(isOpen(q.type)){
   if(answers.every(target=>semanticDifference(value,target)))return 'wrong'
   return 'self'
 }
 return 'wrong'
}
export type Diff={from:string,to:string,type:'same'|'missing'|'extra'|'typo'}
// Levenshtein alignment keeps a single omission from shifting the rest of a sentence.
export function alignment(input:string,target:string,letters=false,strict=false):Diff[]{
 const units=(s:string)=>{
  const text=normalize(s,strict)
  if(letters||strict){
   const raw=letters?[...text]:asWords(text).filter(Boolean)
   return {raw,keys:raw}
  }
  const parts=numericUnits(text)
  return {raw:parts.map(p=>p.source),keys:parts.map(p=>standardSpelling(p.key))}
 }
 const {raw:a,keys:left}=units(input),{raw:b,keys:right}=units(target)
 if(a.length*b.length>200000)return [{from:input,to:target,type:'typo'}]
 const grid=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i+j))
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
  grid[i][j]=Math.min(grid[i-1][j]+1,grid[i][j-1]+1,grid[i-1][j-1]+Number(left[i-1]!==right[j-1]))
 }
 const out:Diff[]=[]
 let i=a.length,j=b.length
 while(i||j){
  if(i && j && left[i-1]===right[j-1])out.push({from:a[--i],to:b[--j],type:'same'})
  else if(i && grid[i][j]===grid[i-1][j]+1)out.push({from:a[--i],to:'',type:'extra'})
  else if(j && grid[i][j]===grid[i][j-1]+1)out.push({from:'',to:b[--j],type:'missing'})
  else out.push({from:a[--i],to:b[--j],type:'typo'})
 }
 return out.reverse()
}
// Select a reference for feedback only. This never awards a score.
export function closestExample(value:string, examples:string[], strict=false,letters=false) {
 const matches=examples.slice(0,12).map(example=>{
  const diff=alignment(value,example,letters,strict)
  const same=diff.filter(part=>part.type==='same').length
  return {example,diff,edits:diff.length-same,same}
 })
 return matches.sort((a,b)=>a.edits-b.edits||b.same-a.same)[0]
}

// Keep the original case and contractions when markings use the normalized alignment.
export function contrastWords(text:string,diff:Diff[],side:'from'|'to',strict=false) {
 const source=asWords(text)
 const parts=diff.flatMap(d=>d[side]?asWords(d[side]).map(()=>d):[])
 const normalized=asWords(normalize(text,strict))
 const count=source.map(token=>asWords(normalize(token,strict)).length)
 if(parts.length!==normalized.length||count.reduce((n,k)=>n+k,0)!==normalized.length)return
 let offset=0
 const result=source.map((word,i)=>{
  const highlight=parts.slice(offset,offset+count[i]).some(d=>d.type!=='same')
  offset+=count[i]
  return {word,highlight}
 })
 if(result.every(w=>w.highlight)||result.every(w=>!w.highlight))return
 return result
}
