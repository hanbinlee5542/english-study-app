import type {Item,Question} from './model'
import {asWords,solutions,normalize} from './grade'
import {formCandidates,pairedSpelling} from '../content/forms'
import {expressionAt} from '../content/anchors'

const symbol=/[\p{L}\p{N}]/u
// Leave a meaningful character for the learner. A final period or question mark is not enough.
export function hintPrefixes(answer:string){
 const positions=Array.from(answer.matchAll(/[\p{L}\p{N}]/gu)).map(m=>m.index!+m[0].length)
 const letters=positions.slice(0,-1).map(i=>answer.slice(0,i))
 const words=asWords(answer).filter(word=>symbol.test(word))
 return {letters,words:words.slice(0,-1)}
}
const sampleWords=(text:string)=>[...text.matchAll(/[a-zÀ-ÿ]+(?:[-'’][a-zÀ-ÿ]+)*/gi)]
const wordKey=(s:string)=>s.replaceAll('’',"'").toLowerCase()

export type ExampleRun={text:string,kind:'plain'|'focus'|'object'}

/** The front of a spelling card hides a whole separated phrase. On the
 * answer side the object remains readable between the two highlighted parts.
 * Treat imported text as data, never as a regular expression. */
export function exampleRuns(item:Item){
 const original=item.example??''
 const runs:ExampleRun[]=[]
 if(!original||item.level>2){
  runs.push({text:original,kind:'plain'})
  return runs
 }
 const tokens=sampleWords(original)
 const words=tokens.map(m=>wordKey(m[0]))
 const targets=[item.en,...(item.alt??[])].map(phrase=>sampleWords(phrase).map(m=>wordKey(m[0])))
  .filter(parts=>parts.length).sort((a,b)=>b.length-a.length)
 let cursor=0
 function add(until:number,kind:ExampleRun['kind']){
  if(until>cursor)runs.push({text:original.slice(cursor,until),kind})
  cursor=until
 }
 for(let n=0;n<words.length;n++){
  const exact=targets.find(parts=>parts.every((word,k)=>word===words[n+k]))
  const phrase=item.level===2?expressionAt(words,n):undefined
  const derived=item.level===1&&formCandidates(words[n]).some(candidate=>candidate.id===item.id)
  const phraseLength=phrase?.entry.id===item.id?phrase.parts.length:0
  const pair=item.level===1&&pairedSpelling(words[n],words[n+1])?.id===item.id
  const count=Math.max(exact?.length??0,derived?1:0,pair?2:0,phraseLength)
  if(!count)continue
  const first=tokens[n],last=tokens[n+count-1]
  add(first.index,'plain')
  if(phrase?.separated&&phraseLength===count){
   add(first.index+first[0].length,'focus')
   add(last.index,'object')
  }
  add(last.index+last[0].length,'focus')
  n+=count-1
 }
 add(original.length,'plain')
 return runs
}

export function maskedExample(item:Item){
 const runs=exampleRuns(item)
 if(!runs.some(r=>r.kind==='focus'))return ''
 const masked=runs.map((run,n)=>{
  if(run.kind==='plain')return run.text
  if(run.kind==='object'||runs[n-1]?.kind==='object')return ''
  return '_____'
 }).join('')
 return /[a-zÀ-ÿ]/i.test(masked)?masked:''
}
export function hintsFor(item:Item,q:Question){
 const answers=solutions(item,q)
 const target=answers[0]
 const {letters,words}=hintPrefixes(target)
 const isSpeech=q.type==='speak'
 const visible=q.type==='repeat'
 const conceal=isSpeech||q.type==='dictate'||q.type==='listen'
 const english=!['meaning','choice','listen'].includes(q.type)
 const complete=answers.map(a=>normalize(a)).filter(Boolean)
 const mightReveal=(str?:string)=>str&&complete.some(v=>normalize(str).includes(v))
 const translate=['repeat','dictate','describe'].includes(q.type)&&!(q.type==='dictate'&&q.cue)
 const hasContext=item.level<=2&&!!(item.senses||item.context||q.cue)
 const alreadyShown=hasContext&&['meaning','choice','repeat'].includes(q.type)
 const example=q.type==='spelling'?item.context?'':maskedExample(item):
   item.example&&!conceal&&!alreadyShown&&!mightReveal(item.example)?item.example:''
 const tip=item.tip&&!conceal&&!mightReveal(item.tip)?item.tip:''
 const short=hintPrefixes(item.ko).letters
 const meaning=translate&&short.length?short[Math.floor(short.length/3)]+'…':''
 const grammar=item.grammar&&!mightReveal(item.grammar)?item.grammar:''
 return {
  letters:visible?[]:letters,
  words:visible||!english?[]:words,
  length:visible?0:Array.from(target).length,
  audio:['spelling','blank','write'].includes(q.type),
  example,tip,meaning,grammar
 }
}
