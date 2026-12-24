import {material} from './materialSource'
import {collectFrom} from '../domain/collection'
import {indexRelations} from '../domain/relations'
import {registerEditions,editionOf} from '../domain/editions'
import {indexPhrases,setAction,setPhraseForms} from '../content/phrases'
import {receipts,unitKey} from '../domain/validation'
import {inSense} from '../domain/senses'
import type {Item} from '../domain/model'

export const baseItems=material.items
for(const [n,prior] of material.prior)registerEditions(baseItems[n],prior)
for(const [n,action] of material.actions)setAction(baseItems[n],action)
for(const [n,forms] of material.phraseForms)setPhraseForms(baseItems[n],forms)
indexPhrases(baseItems)
export const resolved:Item[]=[]
for(const item of baseItems){
 for(const sense of item.senses??[item]){
  const entry=inSense(item,sense.ko)
  const stamp=material.stamps[resolved.length]
  if(!stamp||sense.grade>material.maxGrade||receipts.has(unitKey(entry)))throw Error('문항 범위 오류')
  receipts.set(unitKey(entry),{batch:'release',grade:entry.grade,stamp,edition:editionOf(entry)})
  resolved.push(entry)
 }
}
if(resolved.length!==material.stamps.length)throw Error('문항 수 오류')
indexRelations(baseItems,material.relations)
export const createLibrary=()=>collectFrom(baseItems)
export function registerIndex(build:(items:Item[])=>void){build(baseItems)}
export async function prepareLessons(){return []}
