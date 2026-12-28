import type {Item,Sense} from '../domain/model'
import {inlineText} from './pack'
import placement from '../../content/starter/placement.txt?raw'
import primary from '../../content/starter/primary-contexts.txt?raw'
import {parsePlacements,parsePrimaryContexts,parseStarter,parseStarterTips} from './starterRules'

const places=parsePlacements(inlineText(placement))
const primaryContexts=parsePrimaryContexts(inlineText(primary))
const notes=import.meta.glob<string>('../../content/starter/notes-*.txt',{query:'?raw',import:'default',eager:true})
export const starterTips=parseStarterTips(Object.values(notes).map(inlineText))
const related=import.meta.glob<string>('../../content/starter/extra-*.txt',{query:'?raw',import:'default',eager:true})
const extras=new Map<string,ReturnType<typeof parseStarter>>()
for(const file of Object.values(related)){
 for(const row of parseStarter(inlineText(file))){
  const key='base-'+row.en.toLowerCase()
  if(!extras.has(key))extras.set(key,[])
  extras.get(key)!.push(row)
 }
}
function place(id:string,s:Item|Sense){
 const key=id+'|'+s.ko
 const tip=starterTips.get(key)
 if(tip){
  if(s.tip&&s.tip!==tip)throw Error('기존 풀이가 있는 뜻 '+key)
  s.tip=tip
 }
 const next=places.get(key)
 if(!next)return
 if(next.from!==s.grade)throw Error('이전 어휘 등급 불일치 '+id+' '+s.ko)
 if(next.from!==next.grade)s.priorGrade=s.grade
 s.grade=next.grade
 s.band=next.band
}

export function prepareStarter(item:Item){
 place(item.id,item)
 for(const s of item.senses??[])place(item.id,s)
 const add=extras.get(item.id)
 if(!add)return
 if(!item.ipa||!item.pos)throw Error('기존 발음이나 품사 누락 '+item.id)
 if(!item.senses&&!item.context){
  item.context=primaryContexts.get(item.id+'|'+item.ko)
  if(!item.context)throw Error('기본 뜻의 상황 누락 '+item.id+' '+item.ko)
 }
 item.senses??=[{grade:item.grade,ko:item.ko,en:item.en,topic:item.topic,topics:item.topics??[item.topic],
  pos:item.pos,meanings:item.meanings??[],example:item.example,exampleKo:item.exampleKo,ipa:item.ipa,
  priorGrade:item.priorGrade,band:item.band,tip:item.tip,related:item.related,context:item.context,alt:item.alt}]
 for(const row of add){
  if(!row.context||item.senses.some(s=>s.ko===row.ko))throw Error('추가 뜻을 확인해 주세요. '+item.id+' '+row.ko)
  item.senses.push({...row,ipa:row.ipa||item.ipa,topics:[row.topic],priorGrade:null})
 }
}
