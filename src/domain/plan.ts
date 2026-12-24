import { type Item,type Question,type Config,type Task,type Meta,uid,skillOf } from './model'
import { type Progress, type Track } from './progress'
import {diverseFresh} from './selection'
import {pickOptions,chooseForTest,spellingCue,dictationCue,sample} from './catalog'
import {forTopic,inSense,matchingSenses,nextSense,type SenseScope} from './senses'
import {chooseBlank} from './blank'
import { asWords } from './normalize'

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
export function question(item:Item,type:Task,bank:Item[],retry=0,previousGap?:number,gapLength?:number):Question{
 const parts=asWords(item.en)
 const words=type==='order'?shuffle(parts.map((_,i)=>i)):[]
 if(words.length>1&&words.every((v,i)=>v===i))words.push(words.shift()!)
 const blank=type==='blank'?chooseBlank(item,parts,previousGap===undefined?undefined:{gap:previousGap,...(gapLength?{gapLength}:{})}):{gap:0}
 const choices=['choice','listen'].includes(type)?pickOptions(item,bank,type==='listen'):[]
 if(['choice','listen'].includes(type)&&choices.length!==4)throw new Error('보기 네 개를 만들 수 없어요. 다른 유형을 골라 주세요.')
 const cue=type==='spelling'?spellingCue(item,bank):type==='dictate'?dictationCue(item,bank):undefined
 const personal=item.id.startsWith('user-')?{en:item.en,ko:item.ko}:undefined
 return {id:uid(),item:item.id,...(personal?{personal}:{}),...(cue?{cue}:{}),...(item.senses?{sense:item.ko}:{}),type,retry,choices,words,...blank}
}
export type StudyPlan={rows:{item:Item,type:Task,gap?:number,gapLength?:number}[],fresh:number,reviews:number,adjusted:boolean,replaced:number,scheduled:number}
type Options={pool:Item[],types:Task[],size:number,ratio:number,progress:Progress,meta:Record<string,Meta>,grade?:number|null,now?:number,recommended?:boolean,scope?:SenseScope}

export function plan({pool,types,size,ratio,progress,meta,grade,recommended=false,now=Date.now(),scope}:Options):StudyPlan{
 const source=new Map<string,Item>()
 const allowed=new Map<string,Set<string>>()
 const query=scope?.query.trim().toLowerCase()??''
 for(const i of pool){
   if(!scope||!i.senses?.length){source.set(i.id,i);continue}
   const choices=matchingSenses(i,scope,query)
   if(!choices.length)continue
   allowed.set(i.id,new Set(choices.map(s=>s.ko)))
   source.set(i.id,nextSense(i,choices,grade,meta[i.id],progress.history.get(i.id)))
 }
 const target=size||10
 const due:Track[]=[]
 const seen=new Set<string>()
 const dueTypes=new Map<string,Task>()
 const selection=(item:Item)=>types.filter(t=>useable(item,t))
 for(const entry of progress.due(now)){
   const i=source.get(entry.item)
   if(!i||seen.has(i.id))continue
   const previous=entry.attempts.at(-1)?.sense??i.senses?.[0]?.ko
   if(previous&&allowed.has(i.id)&&!allowed.get(i.id)!.has(previous))continue
   const possible=recommended&&useable(i,entry.last)?[entry.last]:selection(i).filter(t=>skillOf[t]===entry.skill)
   if(!possible.length)continue
   if(previous&&(scope||recommended))source.set(i.id,inSense(i,previous))
   due.push(entry)
   dueTypes.set(i.id,possible.includes(entry.last)?entry.last:possible[0])
   seen.add(i.id)
 }
 const rank=(i:Item)=>(meta[i.id]?.known?20:0)+(grade==null?0:Math.abs(i.grade-grade))
 const buckets=new Map<number,Item[]>(),other:Item[]=[]
 for(const i of source.values()){
  if(seen.has(i.id)||!types.some(t=>useable(i,t)))continue
  if(progress.history.has(i.id)){other.push(i);continue}
  const priority=rank(i)
  if(!buckets.has(priority))buckets.set(priority,[])
  buckets.get(priority)!.push(i)
 }
 const fresh=diverseFresh(buckets,target,source,progress.all)
 other.sort((a,b)=>Number(!!meta[a.id]?.known)-Number(!!meta[b.id]?.known)||progress.history.get(a.id)!.at(-1)!.time-progress.history.get(b.id)!.at(-1)!.time)
 const review=[...due.map(t=>source.get(t.item)!),...other]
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
export const recommendedTypes=(level:number)=>[...new Set(suggested(level))]

// A custom choice remains explicit when switching to an incompatible level.
// Older profiles only stored the list, so keep any non-default selection.
export function typesForLevel(config:Config,level:number){
 const defaults=recommendedTypes(config.level)
 const manual=config.manualTypes??(defaults.length!==config.types.length||!defaults.every((t,n)=>t===config.types[n]))
 return {level,types:manual?config.types:recommendedTypes(level),manualTypes:manual}
}
