import {pictureData} from '../content/scenes'
import type { Item, Question, Task, Attempt } from './model'

const expansions: Record<string,string>={
 "i'm":'i am',"you're":'you are',"we're":'we are',"they're":'they are',"it's":'it is',"that's":'that is',
 "he's":'he is',"she's":'she is',"there's":'there is',"i've":'i have',"you've":'you have',"we've":'we have',"they've":'they have',
 "it'll":'it will',"that'll":'that will',"who'll":'who will',"there'll":'there will',
 "i'll":'i will',"you'll":'you will',"she'll":'she will',"he'll":'he will',"they'll":'they will',"we'll":'we will',
 "don't":'do not',"doesn't":'does not',"didn't":'did not',"won't":'will not',"can't":'cannot',"couldn't":'could not',
 "wouldn't":'would not',"shouldn't":'should not',"isn't":'is not',"aren't":'are not',"wasn't":'was not',"weren't":'were not',
 "haven't":'have not',"hasn't":'has not',"hadn't":'had not',
 "what's":'what is',"where's":'where is',"when's":'when is',"who's":'who is',"how's":'how is',
 "here's":'here is',"let's":'let us',"mustn't":'must not',"needn't":'need not',"mightn't":'might not',
 "should've":'should have',"would've":'would have',"could've":'could have',"might've":'might have',"must've":'must have'
}
const pastParticiple=/^(?:just |already |never |ever |recently |really )*(?:been|begun|built|broken|bought|brought|chosen|come|done|drawn|driven|drunk|eaten|felt|forgotten|found|given|gone|got|gotten|grown|had|heard|hung|kept|known|left|lost|made|met|paid|proofread|read|rewritten|ridden|said|seen|sent|sewn|shown|sold|spoken|spent|stuck|sung|swept|taken|thought|thrown|told|tried|understood|unwound|won|worn|written|[a-z-]+ed)\b/
function expandedForm(value:string,full:string,pronoun:string,part:string,offset:number){
  const after=value.slice(offset+full.length).trimStart()
  if(part==='d'&&/^(i|you|they|he|she|we|it|that|who)$/.test(pronoun)){
   const prior=/^better\b|^already (?:set|reset|shut|put|run|cut|let|hung)\b/.test(after)||
    /\btime $/.test(value.slice(0,offset))&&/^set aside\b/.test(after)||
    pastParticiple.test(after)&&!/^(read|proofread|need|feed|bleed|succeed|speed|proceed|exceed|come)\b/.test(after)
   return pronoun+(prior?' had':' would')
  }
  if(part==='s'&&/^(he|she|it|that|there|who|what)$/.test(pronoun)&&/^(?:(?:just|already|never|ever|recently) |(?:been|got|bought|brought|eaten|forgotten|gotten|had|known|met|said|seen|taken|thought|won|written)\b)/.test(after)&&pastParticiple.test(after)){
   return pronoun+' has'
  }
  return expansions[full]??full
}
function expand(value:string){
 return value.replace(/\b([a-z]+)'([a-z]+)\b/g,(full,base,ending,offset)=>expandedForm(value,full,base,ending,offset)).replace(/\bcan not\b/g,'cannot')
}
export function contractions(text:string){
 if(!/['’‘]/.test(text))return []
 const source=text.replace(/[‘’]/g,"'")
 const value=source.toLowerCase()
 const notes=new Map<string,{short:string,long:string}>()
 for(const match of value.matchAll(/\b([a-z]+)'([a-z]+)\b/g)){
   const [full,base,ending]=match
   const offset=match.index
   const expanded=expandedForm(value,full,base,ending,offset)
   if(expanded===full)continue
   const short=source.slice(offset,offset+full.length)
   const upper=short[0]!==full[0]||base==='i'
   const long=upper?expanded[0].toUpperCase()+expanded.slice(1):expanded
   notes.set(short+'|'+long,{short,long})
 }
 return [...notes.values()]
}
export function normalize(text:string,strict=false){
 const value=text.normalize('NFKC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ')
 if(strict)return value
 return expand(value.toLowerCase().replace(/[.?!…。！？]+$/g,'').replace(/,\s+/g,' ').trim())
}
export const asWords=(s:string)=>s.trim().split(/\s+/)
export const tidy=(w:string)=>w.replace(/^[“"‘(]+|[!?.,:;”"’)]*$/g,'')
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
 const tokens=' '+normalize(answer).replace(/[^a-z0-9é:'-]+/g,' ').trim()+' '
 return concepts.map(group=>({label:group[0],found:group.find(term=>tokens.includes(' '+normalize(term)+' '))}))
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
 const a=standardizedNumbers(normalize(value)),b=standardizedNumbers(normalize(target))
 const negative=/\b(no|not|never|cannot|nothing|nobody|none|neither|nowhere|without)\b/
 const numbers=(s:string)=>s.match(/[+-]?\b\d+(?:\.\d+)?\b/g)?.join(' ')??''
 const positive=(s:string)=>s.replace(/\b(?:do|does|did) not\b/g,'').replace(/\bcannot\b/g,'can').replace(/\b(?:never|not|no)\b/g,'').replace(/\s+/g,' ').trim()
 if(negative.test(a)!==negative.test(b)&&positive(a)===positive(b))return 'negative'
 if(numbers(a)&&numbers(b)&&numbers(a)!==numbers(b))return 'number'
}
export function check(item:Item,q:Question,value:string,strict=false):Attempt['result']{
 const answers=solutions(item,q)
 const exact=strict && !['choice','listen','order','speak','repeat','meaning'].includes(q.type)
 const norm=(v:string)=>{
  if(q.type==='meaning'){
   const compact=normalize(v).replaceAll(' ','')
   // ~ marks a placeholder in dictionary entries such as "~인 것 같다".
   return item.level<=2?compact.replace(/(?<!\d)[~∼](?!\d)/g,''):compact
  }
  const text=normalize(v,exact)
  return !exact&&item.level>=3&&['write','repeat','speak','dictate','describe'].includes(q.type)?standardizedNumbers(text):text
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
 const grid=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i+j))
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
  grid[i][j]=Math.min(grid[i-1][j]+1,grid[i][j-1]+1,grid[i-1][j-1]+Number(a[i-1]!==b[j-1]))
 }
 const out:Diff[]=[]
 let i=a.length,j=b.length
 while(i||j){
  if(i && j && a[i-1]===b[j-1])out.push({from:a[--i],to:b[--j],type:'same'})
  else if(i && grid[i][j]===grid[i-1][j]+1)out.push({from:a[--i],to:'',type:'extra'})
  else if(j && grid[i][j]===grid[i][j-1]+1)out.push({from:'',to:b[--j],type:'missing'})
  else out.push({from:a[--i],to:b[--j],type:'typo'})
 }
 return out.reverse()
}
// Select a reference only for explaining a deferred answer. This never awards a score.
export function closestExample(value:string, examples:string[], strict=false) {
 const matches=examples.slice(0,12).map(example=>{
  const diff=alignment(value,example,false,strict)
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
