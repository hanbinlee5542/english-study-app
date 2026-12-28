import {skillOf,type Item,type Task,type Profile,type Question} from './model'
import type {Promotion} from './promotion'
import {unitKey} from './validation'
import {useable} from './taskSupport'
import {manuallyCompleted} from './manualMastery'
import {sample} from './catalog'
import type {StudyPlan} from './plan'

type Band='previous'|'easy'|'regular'
export function bridgeBand(position:number):Band{
 const index=position%10
 if(index===2||index===7)return 'previous'
 const regular=position<10?0:position<30?1:position<60?3:5
 return [9,5,1,3,8].slice(0,regular).includes(index)?'regular':'easy'
}
// A short spelling can still be an uncommon or abstract sense. Only
// reviewed entry-level vocabulary is in the easier pool.
export const easyA1=(i:Item)=>i.band!==undefined?i.band<=2:
 i.level!==1&&i.en.length<=6&&(i.example??'').split(/\s+/).length<=7

type Row=StudyPlan['rows'][number]
type Review=Row&{scheduled?:boolean}
type Options={
 course:Promotion,position:number,target:number,fresh:Item[],reviews:Review[],old:Row[],
 held:Set<string|undefined>,meta:Profile['meta'],types:Task[],reserved:Question[]
}
export function bridgePlan({course,position,target,fresh,reviews,old,held,meta,types,reserved}:Options):StudyPlan{
 const record=course.records[1],prior=course.records[0]
 const used=new Set(held)
 const counts=new Map(record.areas.map(area=>[area.skill,area.latest.size]))
 const turns=new Map(types.map(t=>[t,0]))
 function note(t:Task,key:string){
  const skill=skillOf[t]
  if(record.units.has(key)&&!record.areas.find(a=>a.skill===skill)?.latest.has(key))
   counts.set(skill,(counts.get(skill)??0)+1)
  turns.set(t,(turns.get(t)??0)+1)
 }
 for(const q of reserved)if(!q.retry)note(q.type,course.keyFor(q)??'')
 function choose(item:Item){
  return types.filter(t=>useable(item,t)).sort((a,b)=>
   (counts.get(skillOf[a])??0)-(counts.get(skillOf[b])??0)||(turns.get(a)??0)-(turns.get(b)??0))[0]
 }
 const previous=old.filter(x=>x.item.grade===0)
 const when=(key:string)=>Math.max(0,...prior.areas.map(a=>a.latest.get(key)?.time??0))
 const seen=[...prior.seen].sort((a,b)=>when(a)-when(b))
 for(const key of seen){
  const item=prior.units.get(key)!
  if(manuallyCompleted(meta,item))continue
  const type=types.find(t=>useable(item,t))
  if(type)previous.push({item,type})
 }
 type Option={item:Item,review?:Review}
 const pools:Record<Band,Option[]>={previous:previous.map(review=>({item:review.item,review})),easy:[],regular:[]}
 // Due reviews take the seat of their own difficulty. The normal 60/20/20
 // rule is not layered on top of the first hundred.
 for(const r of reviews)if(r.scheduled)pools[easyA1(r.item)?'easy':'regular'].push({item:r.item,review:r})
 for(const item of sample(fresh))pools[easyA1(item)?'easy':'regular'].push({item})
 for(const r of reviews)if(!r.scheduled)pools[easyA1(r.item)?'easy':'regular'].push({item:r.item,review:r})
 const indexes={previous:0,easy:0,regular:0}
 function take(band:Band){
  const candidates=pools[band]
  while(indexes[band]<candidates.length){
   const next=candidates[indexes[band]++]
   if(!used.has(unitKey(next.item)))return next
  }
 }
 let before=0,scheduled=0,added=0,adjusted=false
 const rows:Row[]=[]
 while(rows.length<target&&position+rows.length<100){
  const band=bridgeBand(position+rows.length)
  const selection=take(band)??take('easy')??take('regular')??take('previous')
  if(!selection)break
  const {item,review}=selection
  const key=unitKey(item)
  const type=review?.type??choose(item)
  if(!type)continue
  adjusted||=band!==(item.grade===0?'previous':easyA1(item)?'easy':'regular')
  if(item.grade===0)before++
  if(review?.scheduled)scheduled++
  if(!review)added++
  used.add(key)
  note(type,key)
  rows.push({item,type,bridge:true})
 }
 return {rows,available:fresh.length+reviews.length,fresh:added,previous:before,reviews:rows.length-added,
         adjusted:adjusted||rows.length<target,replaced:0,scheduled}
}
