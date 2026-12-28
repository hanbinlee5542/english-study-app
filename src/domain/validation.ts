import type {Item} from './model'
import {editionOf} from './editions'

export type MaterialState='verified'|'pending'|'excluded'|'personal'
export type Access='verified'|'preview'

// A learner's saved meaning is the stable key for a word or expression.
// Generated sentences keep the same ID across edits and use their edition.
export function unitKey(item:Item){
 const gloss=item.level<=2&&!item.pattern?item.ko:''
 return item.id+'|'+gloss
}

// This checksum detects accidental edits. It covers only the chosen sense,
// never other readings that have their own review record.
export function contentStamp(i:Item){
 const text=JSON.stringify([
  i.id,i.level,i.grade,i.topic,i.topics,i.en,i.ko,i.pos,i.context,i.ipa,i.meanings,i.alt,
  i.example,i.exampleKo,i.tip,i.grammar,i.related,i.variants,i.synonym,i.opposite,
  i.literal,i.chunks,i.picture,i.keywords,i.pattern,i.slot,editionOf(i),
  ...(i.band!=null||i.priorGrade!==undefined?[i.band,i.priorGrade]:[]),
 ])
 let stamp=2166136261
 for(let n=0;n<text.length;n++)stamp=Math.imul(stamp^text.charCodeAt(n),16777619)
 return (stamp>>>0).toString(36)
}

export type Receipt={batch:string,grade:number,edition:number,stamp:string,reason?:string}
export function readReceipts(files:Record<string,string>){
 const records=new Map<string,Receipt>()
 for(const [file,data] of Object.entries(files)){
  const batch=file.split('/').at(-1)!.replace(/\.txt$/,'')
  let grade=-1
  for(const raw of data.split(/\r?\n/)){
   const row=raw.trim()
   if(!row||row.startsWith('#'))continue
   if(/^@[0-6]$/.test(row)){grade=Number(row.slice(1));continue}
   const [id,meaning,edition,stamp,reason,...rest]=row.split('|')
   const key=id+'|'+meaning
   if(grade<0||!id||!/^\d+$/.test(edition)||!/^[a-z0-9]+$/.test(stamp)||rest.length||records.has(key))throw Error('검증 기록 오류 · '+batch+' · '+id)
   records.set(key,{batch,grade,edition:Number(edition),stamp,reason:reason||undefined})
  }
 }
 return records
}

export const receipts=new Map<string,Receipt>()
export function installReceipts(files:Record<string,string>){
 const records=readReceipts(files)
 receipts.clear()
 for(const [key,record] of records)receipts.set(key,record)
}

export function materialState(item:Item,records=receipts):MaterialState{
 if(!item.en.trim()||!item.ko.trim())return 'excluded'
 if(item.id.startsWith('user-'))return 'personal'
 const receipt=records.get(unitKey(item))
 if(!receipt)return 'pending'
 // Never allow an unreviewed revision to lift a known exclusion.
 if(receipt.reason)return 'excluded'
 return receipt.grade===item.grade&&receipt.edition===editionOf(item)&&receipt.stamp===contentStamp(item)?'verified':'pending'
}

export function canStudy(item:Item,access?:Access){
 if(access==='verified')return materialState(item)==='verified'
 return !!item.en.trim()&&!!item.ko.trim()&&!receipts.get(unitKey(item))?.reason
}

// These entries are explicitly selected from history. Count only the rows
// about to start, using their recorded meanings, not the base headwords.
export function previewNotice(rows:readonly {item:Item}[]){
 const count=rows.reduce((total,{item})=>total+Number(materialState(item)==='pending'),0)
 return count?'검토 중인 문제 '+count+'개 포함':''
}
