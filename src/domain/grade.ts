import {pictureData} from '../content/scenes'
import {standardSpelling} from '../content/spelling'
import type { Item, Question, Task, Attempt } from './model'

import { asWords, normalize, tidy } from './normalize'
export { asWords, normalize, tidy, contractions } from './normalize'

export function solutions(item:Item,q:Question){
 const isMeaning=['meaning','listen','choice'].includes(q.type)
 if(isMeaning)return [item.ko,...(item.meanings??[])]
 if(q.type==='blank'){
  const words=asWords(item.en)
  const before=words.slice(0,q.gap),after=words.slice(q.gap+1)
  const valid=[tidy(words[q.gap])]
  for(const alt of item.alt??[]){
   const altWords=asWords(alt)
   const end=altWords.length-after.length
   if(end<=before.length)continue
   if([...before,...after].every((word,i)=>word===(i<before.length?altWords[i]:altWords[end+i-before.length]))){
    valid.push(tidy(altWords.slice(before.length,end).join(' ')))
   }
  }
  return [...new Set(valid)]
 }
 if(q.type==='describe')return [...new Set([item.en,...(item.alt??[]),...(pictureData(item.picture)?.examples??[])])]
 return [item.en,...(item.alt??[])]
}
export function imageConcepts(item:Item,answer:string){
 const concepts=pictureData(item.picture)?.concepts??item.keywords?.map(word=>[word])??[]
 const tokens=' '+standardSpelling(normalize(answer)).replace(/[^a-z0-9é:'-]+/g,' ').trim()+' '
 return concepts.map(group=>({label:group[0],found:group.find(term=>tokens.includes(' '+standardSpelling(normalize(term))+' '))}))
}
export const isOpen=(type:Task)=>['describe','write','speak','meaning'].includes(type)

const quantities='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
const tens='- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
function standardizedNumbers(text:string){
 return text.replace(/\b\d{1,3}(?:,\d{3})+\b/g,n=>n.replaceAll(',',''))
  .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](one|two|three|four|five|six|seven|eight|nine))?\b/g,(_,a:string,b:string)=>String(tens.indexOf(a)*10+(b?quantities.indexOf(b):0)))
  .replace(/\b[a-z]+\b/g,word=>{const n=quantities.indexOf(word);return n<0?word:String(n)})
}
export function semanticDifference(value:string,target:string){
 const a=standardizedNumbers(standardSpelling(normalize(value))),b=standardizedNumbers(standardSpelling(normalize(target)))
 const negative=/\b(no|not|never|cannot|nothing|nobody|none|neither|nowhere|without)\b/
 const numbers=(s:string)=>s.match(/[+-]?\b\d+(?:\.\d+)?\b/g)?.join(' ')??''
 const positive=(s:string)=>s.replace(/\b(?:do|does|did) not\b/g,'').replace(/\bcannot\b/g,'can').replace(/\b(?:never|not|no)\b/g,'').replace(/\s+/g,' ').trim()
 if(negative.test(a)!==negative.test(b)&&positive(a)===positive(b))return 'negative'
 if(numbers(a)&&numbers(b)&&numbers(a)!==numbers(b))return 'number'
}
export function strictFor(type:Task,enabled:boolean){
 return enabled&&!['choice','listen','order','speak','repeat','meaning'].includes(type)
}
export function check(item:Item,q:Question,value:string,strict=false):Attempt['result']{
 const answers=solutions(item,q)
 const exact=strictFor(q.type,strict)
 const expression=!exact&&item.level>1&&['write','repeat','speak','dictate','describe','blank'].includes(q.type)
 const norm=(v:string)=>{
  if(q.type==='meaning'){
   const compact=normalize(v).replaceAll(' ','')
   // ~ marks a placeholder in dictionary entries such as "~인 것 같다".
   return item.level<=2?compact.replace(/(?<!\d)[~∼](?!\d)/g,''):compact
  }
  const text=normalize(v,exact)
  if(!expression)return text
  const spelling=standardSpelling(text)
  return item.level>=3&&q.type!=='blank'?standardizedNumbers(spelling):spelling
 }
 const actual=norm(value)
 if(actual&&answers.some(a=>norm(a)===actual))return 'correct'
 if(q.type==='describe') return 'self'
 if(q.type==='meaning'){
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
 const units=(s:string)=>letters?[...normalize(s,strict)]:asWords(normalize(s,strict)).filter(Boolean)
 const a=units(input),b=units(target)
 if(a.length*b.length>200000)return [{from:input,to:target,type:'typo'}]
 // Keep the typed words for feedback, but don't flag accepted spellings
 // as a second mistake when the learner missed a different word.
 const key=(token:string)=>standardizedNumbers(standardSpelling(token))
 const left=letters||strict?a:a.map(key),right=letters||strict?b:b.map(key)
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
 const parts=diff.filter(d=>d[side])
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
