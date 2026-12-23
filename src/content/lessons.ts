import {gunzipSync} from 'fflate'
import type {Item} from '../domain/model'
import {setAction} from './anchors'

type Frame=[id:string,level:number,grammar:string,tip:string,offset?:number]
type Row=[frame:number,slot:string,topic:string,grade:number,english:string,translation:string,glosses:string[],alternatives:string[]]
type Pack=[{version:number,frames:number,levels:number[],actions?:Record<string,[string,string?]>},Frame[],Row[]]

export function decodeLessons(bytes:Uint8Array):Item[]{
 const [info,frames,rows]=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(gunzipSync(bytes))) as Pack
 if(info.version!==1||frames.length!==info.frames||rows.length!==info.levels.reduce((n,x)=>n+x,0))throw Error('문장 자료 버전 오류')
 return rows.map(([n,slot,topic,grade,english,ko,korean,alternatives])=>{
  const [pattern,level,grammar,tip,offset]=frames[n]
  const parts=english.split('~')
  const item:Item={id:'drill:'+pattern+':'+slot,pattern,slot,level,grade,topic,grammar,tip,en:parts.join(' '),ko}
  const action=info.actions?.[slot]
  if(action&&offset!==undefined){
   const [phrase,ref]=action
   const skip=ref&&/^\d+$/.test(ref)?Number(ref):0
   setAction(item,{offset,phrase,sense:skip?undefined:ref,skip})
  }
  if(korean.length){
    item.literal=korean.join(' / ')
    item.chunks=parts.map((part,i)=>[part,korean[i]])
  }
  if(alternatives.length)item.alt=alternatives
  return item
 })
}
