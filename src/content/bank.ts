import type { Item, Sense } from '../domain/model'
import {registerTranslations} from '../domain/editions'
import {collectFrom} from '../domain/collection'
import {indexRelations} from '../domain/relations'
import links from './relations.txt?raw'
import featuredForms from './featured-forms.txt?raw'
import {indexPhrases,setPhraseForms} from './anchors'
import {spellings} from './spelling'
import {indexStudyTopics} from './subtopics'
import fallback from './diagnostic.txt?raw'
import words from './featured.txt?raw'
import secondary from './featured-senses.txt?raw'
import phrases from './sentences.txt?raw'
import long from './long.txt?raw'

import {installReceipts,receipts,type Receipt} from '../domain/validation'
import {inlineText} from './pack'
import {prepareStarter} from './starter'
import {introPairs} from './intro'
import introductory from '../../content/starter/intro.txt?raw'

const reviews=import.meta.glob<string>('../../content/validation/*.txt',{query:'?raw',import:'default',eager:true})
installReceipts(Object.fromEntries(Object.entries(reviews).map(([file,data])=>[file,inlineText(data)])))
export {spellings}

function parse(file:string){
 return file.split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#')).map(row=>row.split('|'))
}
function itemId(en:string){
 return 'base-'+en.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'')
}
function prepareWord(entry:Item){
 prepareStarter(entry)
 indexStudyTopics(entry)
 const rule=spellings.get(entry.en.toLowerCase())
 if(!rule)return entry
 if(!rule.gloss||entry.ko===rule.gloss)entry.alt=rule.forms
 for(const sense of entry.senses??[]){
  if(!rule.gloss||sense.ko===rule.gloss)sense.alt=rule.forms
 }
 return entry
}

const handpicked:Item[]=[
 ...parse(words).map(([level,grade,topic,en,ko,meanings,example,exampleKo,tip,ipa,pos,related,alt,context])=>({
  id:itemId(en),en,ko,level:+level,grade:+grade,topic,meanings:meanings?.split(',').filter(Boolean),example,exampleKo,tip,ipa,pos,related,context,alt:alt?alt.split(',').filter(Boolean):undefined
 })),
 ...parse(phrases).map(([level,grade,topic,en,ko,tip,alt,picture,keywords,grammar])=>({
  id:itemId(en),en,ko,level:+level,grade:+grade,topic,tip,grammar,alt:alt?.split(',').filter(Boolean),picture,keywords:keywords?.split(',')
 })),
 ...parse(long).map(([level,grade,topic,parts,ko,kParts,grammar,tip])=>{
   const en=parts.replaceAll('~','')
   const item={id:itemId(en),en,ko,level:+level,grade:+grade,topic,grammar,tip,literal:kParts.replaceAll('~',' / '),
   chunks:parts.split('~').map((v,i)=>[v.trim(),kParts.split('~')[i]] as [string,string])}
   return item
 }),
 ...introPairs(inlineText(introductory))
]
for(const [en,grade,topic,pos,gloss,context,example,exampleKo,tip,related] of parse(secondary)){
 const item=handpicked.find(i=>i.en===en&&i.level===1)
 if(!item?.pos||!item.ipa)throw Error('Missing primary word '+en)
 item.senses??=[{grade:item.grade,topic:item.topic,topics:[item.topic],pos:item.pos,ko:item.ko,meanings:item.meanings??[],
    ipa:item.ipa,context:item.context,example:item.example,exampleKo:item.exampleKo,tip:item.tip,related:item.related}]
 const [ko,...meanings]=gloss.split('/')
 item.senses.push({grade:+grade,topic,topics:[topic],pos,ko,meanings,ipa:item.ipa,context,example,exampleKo,tip,related})
}
for(const item of handpicked){
 if(item.level===1)prepareWord(item)
 else if(item.level>=3)registerTranslations(item)
}
// Recognize inflections for lookup and hints without accepting a different tense as a correct answer.
for(const [en,...forms] of parse(featuredForms)){
 const expression=handpicked.find(i=>i.en===en&&i.level===2)
 if(!expression||!forms.length)throw Error('Missing expression or forms for '+en)
 setPhraseForms(expression,forms)
}
// Extra B1 question while the full pack loads. loadLexicon replaces it
// with the identical entry and keeps its original saved ID.
export const baseItems=[...handpicked,...parseTsv(inlineText(fallback))]
indexPhrases(baseItems)
// Optional dictionary features register when the study or library view loads.
const indexes=new Set<(items:Item[])=>void>()
export function registerIndex(build:(items:Item[])=>void){
 indexes.add(build)
 build(baseItems)
}
export function loadLexicon(text:string){
 const data=parseTsv(text)
 // A static host can return an HTML fallback with status 200 for a missing file.
 if(!data.length||data.some(item=>!item.en?.trim()||!item.ko?.trim()||!item.pos||!item.topic||
   !Number.isInteger(item.grade)||item.grade<0||item.grade>6))throw Error('어휘 자료 오류')
 baseItems.splice(handpicked.length)
 indexPhrases(baseItems)
 for(const entry of data)baseItems.push(entry)
 for(const build of indexes)build(baseItems)
 indexRelations(baseItems,links)
}
export function loadLessons(lessons:Item[],verified?:Map<string,Receipt>){
 if(verified)for(const [key,row] of verified)receipts.set(key,row)
 for(const item of lessons){
  if(!item.slot)indexStudyTopics(item)
  baseItems.push(item)
 }
 indexPhrases(baseItems)
}
function parseTsv(text:string):Item[]{
 return text.trim().split(/\r?\n/).filter(Boolean).map(line=>{
  const [grade,topic,pos,en,gloss,ipa,data,example,exampleKo,tip,related,context,band]=line.split('\t')
  const [ko,...meanings]=gloss.split('/')
  const topics=topic.split('/')
  const item={id:itemId(en),grade:Number(grade),topic:topics[0],topics,pos,en,ko,meanings,ipa,level:1,
   ...(band?{priorGrade:null,band:Number(band)}:{})}
  if(!data)return prepareWord(example?{...item,example,exampleKo,tip,related,context}:item)
  const rows:string[][]=JSON.parse(data)
  const senses:Sense[]=rows.map(([g,t,p,k,context,example,exampleKo,pron,spelling,tip,related])=>{
   const [ko,...meanings]=k.split('/')
   const topics=t.split('/')
   return {en:spelling||en,grade:+g,topic:topics[0],topics,pos:p,ko,meanings,context,example,exampleKo,ipa:pron||ipa,tip,related}
  })
  return prepareWord({...item,...senses[0],senses})
 })
}
export const createLibrary=()=>collectFrom(baseItems)
