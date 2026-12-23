import type {Item,Question} from './model'
import {asWords,solutions,normalize} from './grade'

const symbol=/[\p{L}\p{N}]/u
// Leave a meaningful character for the learner. A final period or question mark is not enough.
export function hintPrefixes(answer:string){
 const positions=Array.from(answer.matchAll(/[\p{L}\p{N}]/gu)).map(m=>m.index!+m[0].length)
 const letters=positions.slice(0,-1).map(i=>answer.slice(0,i))
 const words=asWords(answer).filter(word=>symbol.test(word))
 return {letters,words:words.slice(0,-1)}
}
export function hintsFor(item:Item,q:Question){
 const answers=solutions(item,q)
 const target=answers[0]
 const {letters,words}=hintPrefixes(target)
 const isSpeech=q.type==='speak'
 const visible=q.type==='repeat'
 const conceal=isSpeech||q.type==='dictate'
 const english=!['meaning','choice','listen'].includes(q.type)
 const complete=answers.map(a=>normalize(a)).filter(Boolean)
 const mightReveal=(str?:string)=>str&&complete.some(v=>normalize(str).includes(v))
 const translate=['repeat','dictate','describe'].includes(q.type)
 const example=item.example&&!conceal&&!mightReveal(item.example)?item.example:''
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
