import {gunzipSync} from 'fflate'
import {registerEditions} from '../domain/editions'
import type {Item} from '../domain/model'
import {setAction,setAdjectives,setInsertion,setPhraseForms} from './anchors'

type Frame=[id:string,level:number,grammar:string,tip:string,offset?:number]
type Row=[frame:number,slot:string,topic:string,grade:number,english:string,translation:string,glosses:string[],alternatives:string[]]
type Reading=[grade:number,topic:string,gloss:string,context:string,example:string,translation:string,tip:string]
type Expression=[grade:number,topic:string,en:string,gloss:string,example:string,translation:string,tip:string,forms:string[],senses?:[string,string,Reading[]]]
type Earlier={en:string,ko:string,literal:string,alt:string}
type Pack=[{version:number,previous?:Record<string,Earlier[]>,previousLessons?:Record<string,Item[]>,frames:number,levels:number[],actions?:Record<string,[string,string?]>,insertions?:Record<string,string>,adjectives?:Record<string,string>},Frame[],Row[],Expression[]?,Item[]?]

// Check the declared size before allocating space, including when a host
// returns its HTML error page with a success status.
export function decodeTextPack(bytes:Uint8Array){
 if(bytes.length<18||bytes[0]!==31||bytes[1]!==139)throw Error('자료 압축 형식 오류')
 const size=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(bytes.length-4,true)
 if(!size||size>32*1024*1024)throw Error('자료 크기 오류')
 const plain=gunzipSync(bytes)
 if(plain.byteLength!==size)throw Error('불완전한 학습 자료')
 return new TextDecoder('utf-8',{fatal:true}).decode(plain)
}

export function decodeLessons(bytes:Uint8Array):Item[]{
 const [info,frames,rows,expressions=[],edited=[]]=JSON.parse(decodeTextPack(bytes)) as Pack
 if(info.version!==1||frames.length!==info.frames||rows.length!==info.levels.reduce((n,x)=>n+x,0))throw Error('문장 자료 버전 오류')
 const makeItem=([n,slot,topic,grade,english,ko,korean,alternatives]:Row):Item=>{
  const [pattern,level,grammar,tip,offset]=frames[n]
  const parts=english.split('~')
  const item:Item={id:'drill:'+pattern+':'+slot,pattern,slot,level,grade,topic,grammar,tip,en:parts.join(' '),ko}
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
   registerEditions(item,previous.map(({en,ko,literal,alt})=>
    makeItem([n,slot,topic,grade,format(en),ko,literal?literal.split('~'):[],alt?alt.split(';').map(format):[]])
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
 return items
}
