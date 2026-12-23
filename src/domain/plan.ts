import { type Item,type Question,type Config,type Task,type Meta,uid,skillOf } from './model'
import { type Progress, type Track } from './progress'
import {allMeanings,forTopic} from './senses'
import { asWords, normalize,tidy } from './grade'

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
function disjointOptions(item:Item,bank:Item[]){
 const normKo=(s:string)=>normalize(s).replaceAll(' ','')
 const seen=new Set(allMeanings(item).map(normKo))
 const possibilities=bank.filter(i=>i.level===item.level&&i.ko&&i.id!==item.id&&i.en.toLowerCase()!==item.en.toLowerCase())
 const choices=[item.ko]
 for(const other of shuffle(possibilities)){
   const meanings=allMeanings(other).map(normKo)
   if(meanings.some(m=>seen.has(m)))continue
   meanings.forEach(m=>seen.add(m))
   choices.push(other.ko)
   if(choices.length===4)break
 }
 return choices.length===4?shuffle(choices):[]
}
export function question(item:Item,type:Task,bank:Item[],retry=0):Question{
 const parts=asWords(item.en)
 const words=type==='order'?shuffle(parts.map((_,i)=>i)):[]
 if(words.length>1&&words.every((v,i)=>v===i))words.push(words.shift()!)
 const gaps=parts.map((_,i)=>i).filter(i=>tidy(parts[i]).length>2)
 const gap=gaps.length?gaps[Math.floor(Math.random()*gaps.length)]:0
 const choices=['choice','listen'].includes(type)?disjointOptions(item,bank):[]
 if(['choice','listen'].includes(type)&&choices.length!==4)throw new Error('보기 네 개를 만들 수 없어요. 다른 유형을 골라 주세요.')
 return {id:uid(),item:item.id,...(item.senses?{sense:item.ko}:{}),type,retry,choices,words,gap}
}
export type StudyPlan={rows:{item:Item,type:Task}[],fresh:number,reviews:number,adjusted:boolean}
type Options={pool:Item[],types:Task[],size:number,ratio:number,progress:Progress,meta:Record<string,Meta>,grade?:number|null,now?:number}

export function plan({pool,types,size,ratio,progress,meta,grade,now=Date.now()}:Options):StudyPlan{
 const source=new Map(pool.map(i=>[i.id,i]))
 const target=size||10
 const due:Track[]=[]
 const seen=new Set<string>()
 const dueTypes=new Map<string,Task>()
 const selection=(item:Item)=>types.filter(t=>useable(item,t))
 for(const entry of progress.due(now)){
   const i=source.get(entry.item)
   if(!i||seen.has(i.id))continue
   const possible=selection(i).filter(t=>skillOf[t]===entry.skill)
   if(!possible.length)continue
   due.push(entry)
   dueTypes.set(i.id,possible.includes(entry.last)?entry.last:possible[0])
   seen.add(i.id)
 }
 const rank=(i:Item)=>(meta[i.id]?.known?20:0)+(grade==null?0:Math.abs(i.grade-grade))
 const unused=shuffle(pool.filter(i=>!seen.has(i.id)&&selection(i).length>0)).sort((a,b)=>rank(a)-rank(b))
 const fresh=unused.filter(i=>!progress.history.has(i.id))
 const other=unused.filter(i=>progress.history.has(i.id)).sort((a,b)=>progress.history.get(a.id)!.at(-1)!.time-progress.history.get(b.id)!.at(-1)!.time)
 const review=[...due.map(t=>source.get(t.item)!),...other]
 const overdue=due.filter(t=>t.card.due.getTime()<now-86400000).length
 const expected=Math.round(target*(ratio===-1?(overdue>=target?.8:overdue>=target/2?.6:.4):ratio/100))
 const nr=Math.min(review.length,Math.max(expected,target-fresh.length))
 const nf=Math.min(fresh.length,target-nr)
 const selected=shuffle([...review.slice(0,nr),...fresh.slice(0,nf)])
 let cycle=0
 const rows=selected.map(item=>{
   const possible=selection(item)
   return {item,type:dueTypes.get(item.id)??possible[cycle++%possible.length]}
 })
 return {rows,fresh:nf,reviews:nr,adjusted:nr!==expected||rows.length!==target}
}
export const suggested=(level:number):Task[]=>level===1?['choice','spelling','choice','meaning']:level===2?['choice','order','blank','spelling']:['choice','blank','order','write']
export const taskForTrack=(t:Track)=>t.last
export function testQuestion(bank:Item[],grade:number,used:string[]){
 const sample=shuffle(bank.filter(i=>i.level===1&&!used.includes(i.id))).sort((a,b)=>Math.abs(a.grade-grade)-Math.abs(b.grade-grade))[0]
 if(!sample)throw new Error('진단에 쓸 단어가 부족해요.')
 return question(sample,'choice',bank)
}
