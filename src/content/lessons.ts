import {decodeTextPack} from './pack'
import {readReceipts} from '../domain/validation'
import {registerEditions} from '../domain/editions'
import type {Item} from '../domain/model'
import {setAction,setAdjectives,setInsertion,setPhraseForms} from './anchors'

export {decodeTextPack} from './pack'

type PracticeReviews={tag:string,files:Record<string,string>}
export function checkedReviews(pack:PracticeReviews|undefined,expected:string){
 if(!pack||pack.tag!==expected)throw Error('문장 검증 기록 버전 오류')
 const batch=readReceipts(pack.files)
 for(const key of batch.keys())if(!/^(?:drill|phrase|lesson):/.test(key))throw Error('문장 검증 기록 오류')
 return batch
}

type Frame=[id:string,level:number,grammar:string,tip:string,offset?:number]
type Row=[frame:number,slot:string,topic:string,grade:number,english:string,translation:string,glosses:string[],alternatives:string[]]
type Reading=[grade:number,topic:string,gloss:string,context:string,example:string,translation:string,tip:string]
type Expression=[grade:number,topic:string,en:string,gloss:string,example:string,translation:string,tip:string,forms:string[],senses?:[string,string,Reading[]]]
type Earlier={en:string,ko:string,literal:string,alt:string}
type Pack=[{version:number,reviews?:PracticeReviews,explanations?:Record<string,[number,string,string]>,previous?:Record<string,Earlier[]>,previousLessons?:Record<string,Item[]>,frames:number,levels:number[],actions?:Record<string,[string,string?]>,insertions?:Record<string,string>,adjectives?:Record<string,string>},Frame[],Row[],Expression[]?,Item[]?]

export function decodeLessons(bytes:Uint8Array):Item[]{
 return decodeLessonPack(bytes).items
}

export function decodeLessonPack(bytes:Uint8Array,expected:string|undefined=import.meta.env.DAYLING_PRACTICE_TAG){
 const [info,frames,rows,expressions=[],edited=[]]=JSON.parse(decodeTextPack(bytes)) as Pack
 if(info.version!==1||frames.length!==info.frames||rows.length!==info.levels.reduce((n,x)=>n+x,0))throw Error('문장 자료 버전 오류')
 const makeItem=([n,slot,topic,grade,english,ko,korean,alternatives]:Row,edition=Infinity):Item=>{
  const [pattern,level,grammar,tip,offset]=frames[n]
  const parts=english.split('~')
  const item:Item={id:'drill:'+pattern+':'+slot,pattern,slot,level,grade,topic,grammar,tip,en:parts.join(' '),ko}
  const note=info.explanations?.[pattern+':'+slot]
  if(note&&edition>=note[0]){
   item.grammar=note[1]
   item.tip=note[2]
  }
  const action=info.actions?.[slot]
  if(action&&offset!==undefined){
   const [phrase,ref]=action
   const skip=ref&&/^\d+$/.test(ref)?Number(ref):0
   setAction(item,{offset,phrase,sense:skip?undefined:ref,skip})
  }
  const adjective=info.adjectives?.[slot]
  if(adjective&&offset!==undefined)setAdjectives(item,offset,adjective)
  if(korean.length){
    item.literal=korean.join(' / ')
    item.chunks=parts.map((part,i)=>[part,korean[i]])
  }
  if(alternatives.length){
    item.alt=alternatives
    const inserted=info.insertions?.[slot]
    if(inserted)setInsertion(item,inserted)
   }
  return item
 }
 const items=rows.map(row=>{
  const item=makeItem(row)
  const previous=info.previous?.[item.pattern+':'+item.slot]
  if(previous?.length){
   const [n,slot,topic,grade]=row
   const format=(text:string)=>item.level===2?text:text.charAt(0).toUpperCase()+text.slice(1)
   registerEditions(item,previous.map(({en,ko,literal,alt},edition)=>
    makeItem([n,slot,topic,grade,format(en),ko,literal?literal.split('~'):[],alt?alt.split(';').map(format):[]],edition)
   ))
  }
  return item
 })
 for(const [grade,topic,en,gloss,example,exampleKo,tip,forms,senses] of expressions){
   const [ko,...meanings]=gloss.split('/')
   const item:Item={id:'phrase:'+en.toLowerCase().replace(/[^a-z]+/g,'-'),en,ko,meanings,example,exampleKo,tip,level:2,grade,topic}
   if(senses){
    const [ipa,context,extra]=senses
    const pos='동사구'
    Object.assign(item,{ipa,context,pos})
    item.senses=[{ipa,context,pos,topic,topics:[topic],grade,ko,meanings,example,exampleKo,tip}]
    for(const [grade,topic,gloss,context,example,exampleKo,tip] of extra){
     const [ko,...meanings]=gloss.split('/')
     item.senses.push({ipa,context,pos,topic,topics:[topic],grade,ko,meanings,example,exampleKo,tip})
    }
   }
   setPhraseForms(item,forms)
   items.push(item)
 }
 for(const item of edited){
   if(!item.id.startsWith('lesson:')||!item.ko.trim()||!item.en.trim()||!item.tip?.trim())throw Error('추가 문장 자료 오류')
   const history=info.previousLessons?.[item.id]
   if(history?.length)registerEditions(item,history)
   items.push(item)
 }
 // A late download may still be discarded. Install reviews only with its items.
 return {items,reviews:expected?checkedReviews(info.reviews,expected):undefined}
}
