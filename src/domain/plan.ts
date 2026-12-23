import { type Item,type Question,type Config,type Task,type Meta,uid,skillOf } from './model'
import { type Progress, type Track } from './progress'
import {pickOptions,chooseForTest,spellingCue,sample} from './catalog'
import {forTopic,inSense} from './senses'
import { asWords,tidy } from './grade'

export function shuffle<T>(input:T[]){
 const out=input.slice()
 for(let i=out.length-1;i>0;--i){
   const j=Math.floor(Math.random()*(i+1))
   ;[out[i],out[j]]=[out[j],out[i]]
 }
 return out
}
export const useable=(item:Item,type:Task)=>{
 if(!item.ko.trim())return false
 switch(type){
   case 'order':return asWords(item.en).length>=2
   case 'write':return item.level>=3
   case 'describe':return !!item.picture
   case 'spelling':return item.level<=2
   case 'blank':return item.level>=2&&asWords(item.en).length>=2
   default:return true
 }
}
export function filterItems(items:Item[],config:Config){
 const search=config.query.trim().toLowerCase()
 const pool:Item[]=[]
 for(const item of items){
  if(item.level!==config.level)continue
  const projected=forTopic(item,config,search)
  if(projected&&config.types.some(type=>useable(projected,type)))pool.push(projected)
 }
 return pool
}
export function question(item:Item,type:Task,bank:Item[],retry=0):Question{
 const parts=asWords(item.en)
 const words=type==='order'?shuffle(parts.map((_,i)=>i)):[]
 if(words.length>1&&words.every((v,i)=>v===i))words.push(words.shift()!)
 const gaps=parts.map((_,i)=>i).filter(i=>tidy(parts[i]).length>2)
 const gap=gaps.length?gaps[Math.floor(Math.random()*gaps.length)]:0
 const choices=['choice','listen'].includes(type)?pickOptions(item,bank):[]
 if(['choice','listen'].includes(type)&&choices.length!==4)throw new Error('보기 네 개를 만들 수 없어요. 다른 유형을 골라 주세요.')
 const personal=item.id.startsWith('user-')?{en:item.en,ko:item.ko}:undefined
 return {id:uid(),item:item.id,...(personal?{personal}:{}),...(type==='spelling'?{cue:spellingCue(item,bank)}:{}),...(item.senses?{sense:item.ko}:{}),type,retry,choices,words,gap}
}
export type StudyPlan={rows:{item:Item,type:Task}[],fresh:number,reviews:number,adjusted:boolean,replaced:number,scheduled:number}
type Options={pool:Item[],types:Task[],size:number,ratio:number,progress:Progress,meta:Record<string,Meta>,grade?:number|null,now?:number,recommended?:boolean}

export function plan({pool,types,size,ratio,progress,meta,grade,recommended=false,now=Date.now()}:Options):StudyPlan{
 const source=new Map(pool.map(i=>[i.id,i]))
 const target=size||10
 const due:Track[]=[]
 const seen=new Set<string>()
 const dueTypes=new Map<string,Task>()
 const selection=(item:Item)=>types.filter(t=>useable(item,t))
 for(const entry of progress.due(now)){
   const i=source.get(entry.item)
   if(!i||seen.has(i.id))continue
   const possible=recommended&&useable(i,entry.last)?[entry.last]:selection(i).filter(t=>skillOf[t]===entry.skill)
   if(!possible.length)continue
   due.push(entry)
   dueTypes.set(i.id,possible.includes(entry.last)?entry.last:possible[0])
   seen.add(i.id)
 }
 const rank=(i:Item)=>(meta[i.id]?.known?20:0)+(grade==null?0:Math.abs(i.grade-grade))
 const buckets=new Map<number,Item[]>(),other:Item[]=[]
 for(const i of pool){
  if(seen.has(i.id)||!types.some(t=>useable(i,t)))continue
  if(progress.history.has(i.id)){other.push(i);continue}
  const priority=rank(i)
  if(!buckets.has(priority))buckets.set(priority,[])
  buckets.get(priority)!.push(i)
 }
 const fresh:Item[]=[]
 const pickedPatterns=new Set<string>(),pickedSlots=new Set<string>()
 for(const key of [...buckets.keys()].sort((a,b)=>a-b)){
  const deferred:Item[]=[]
  for(const item of sample(buckets.get(key)!)){
   if(item.pattern&&pickedPatterns.has(item.pattern)||item.slot&&pickedSlots.has(item.slot)){
    deferred.push(item)
    continue
   }
   fresh.push(item)
   if(item.pattern)pickedPatterns.add(item.pattern)
   if(item.slot)pickedSlots.add(item.slot)
   if(fresh.length>=target)break
  }
  if(fresh.length>=target)break
  for(const item of deferred){
   if(item.slot&&pickedSlots.has(item.slot))continue
   if(item.slot)pickedSlots.add(item.slot)
   fresh.push(item)
   if(fresh.length>=target)break
  }
  if(fresh.length<target){
   const ids=new Set(fresh.map(i=>i.id))
   for(const item of deferred){
    if(!ids.has(item.id))fresh.push(item)
    if(fresh.length>=target)break
   }
  }
  if(fresh.length>=target)break
 }
 other.sort((a,b)=>Number(!!meta[a.id]?.known)-Number(!!meta[b.id]?.known)||progress.history.get(a.id)!.at(-1)!.time-progress.history.get(b.id)!.at(-1)!.time)
 const review=[...due.map(t=>recommended?inSense(source.get(t.item)!,t.attempts.at(-1)?.sense):source.get(t.item)!),...other]
 const overdue=due.filter(t=>t.card.due.getTime()<now-86400000).length
 const expected=Math.round(target*(ratio===-1?(overdue>=target?.8:overdue>=target/2?.6:.4):ratio/100))
 const nr=Math.min(review.length,Math.max(expected,target-fresh.length))
 const nf=Math.min(fresh.length,target-nr)
 const selected=shuffle([...review.slice(0,nr),...fresh.slice(0,nf)])
 // Reserve one compatible slot when a scarce picture prompt is explicitly requested.
 if(types.includes('describe')&&selected.length>=new Set(types).size){
   let picture=selected.find(i=>i.picture&&!dueTypes.has(i.id))
   if(!picture){
    const candidates=pool.filter(i=>i.picture&&!dueTypes.has(i.id)&&useable(i,'describe'))
    for(const replacement of sample(candidates)){
     const slot=selected.findIndex(i=>!dueTypes.has(i.id)&&progress.history.has(i.id)===progress.history.has(replacement.id))
     if(slot<0)continue
     selected[slot]=replacement
     picture=replacement
     break
    }
   }
   if(picture)dueTypes.set(picture.id,'describe')
 }
 let cycle=0
 const rows=selected.map(item=>{
   const possible=selection(item)
   return {item,type:dueTypes.get(item.id)??possible[cycle++%possible.length]}
 })
 const replaced=nr>expected?nr-expected:Math.min(0,target-expected-nf)
 return {rows,fresh:nf,reviews:nr,scheduled:Math.min(nr,due.length),replaced,adjusted:nr!==expected||rows.length!==target}
}
export const suggested=(level:number):Task[]=>level===1?['choice','spelling','choice','meaning']:level===2?['choice','order','blank','spelling']:['choice','blank','order','write']
export function testQuestion(bank:Item[],grade:number,used:string[]){
 const selected=chooseForTest(bank,grade,new Set(used))
 if(!selected)throw new Error('진단에 쓸 단어가 부족해요.')
 return question(selected,'choice',bank)
}
