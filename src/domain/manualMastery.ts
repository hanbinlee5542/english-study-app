import type {Item,Meta,Profile} from './model'
import {recordedSense} from './legacySenses'

// A bookmark can move between meanings. New overrides keep their own gloss.
// A legacy override with no recorded gloss belongs to the original meaning.
function legacyGloss(m:Meta,item:Item){
 return recordedSense(item.id,m.sense)??item.senses?.[0]?.ko??item.ko
}

export function manualFor(m:Meta|undefined,item:Item){
 if(!m||m.deleted)return null
 if(!item.senses?.length)return m.manual
 return m.manualBySense?.find(entry=>entry.sense===item.ko)?.state??
  (legacyGloss(m,item)===item.ko?m.manual:null)
}

export function manuallyCompleted(meta:Profile['meta'],item:Item):boolean{
 return manualFor(meta[item.id],item)===4
}

export function manualChange(m:Meta|undefined,item:Item,state:number|null):Partial<Meta>{
 if(!item.senses?.length)return {manual:state}
 const manualBySense=[...m?.manualBySense??[]]
 if(m&&m.manual!==null){
  const sense=legacyGloss(m,item)
  if(!manualBySense.some(entry=>entry.sense===sense))manualBySense.push({sense,state:m.manual})
 }
 const others=manualBySense.filter(entry=>entry.sense!==item.ko)
 if(state!==null)others.push({sense:item.ko,state})
 return {manual:null,manualBySense:others}
}
