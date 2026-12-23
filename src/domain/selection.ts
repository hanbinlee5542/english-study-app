import {sample} from './catalog'
import type {Item,Attempt} from './model'

// A large theme should not crowd small ones out of a mixed lesson.
function* byTopic(items:Item[]){
 const groups=new Map<string,Item[]>()
 for(const i of items){
  if(!groups.has(i.topic))groups.set(i.topic,[])
  groups.get(i.topic)!.push(i)
 }
 const streams=[...sample(Array.from(groups.values()))].map(group=>sample(group))
 while(streams.length){
  for(let i=streams.length-1;i>=0;i--){
   const next=streams[i].next()
   if(next.done)streams.splice(i,1)
   else yield next.value
  }
 }
}

export function diverseFresh(buckets:Map<number,Item[]>,target:number,source:Map<string,Item>,history:Attempt[]){
 const selected:Item[]=[]
 const patterns=new Set<string>(),slots=new Set<string>()
 const recentPatterns=new Set<string>(),recentSlots=new Set<string>()
 for(const a of history.slice(-24)){
  const item=source.get(a.item)
  if(item?.pattern)recentPatterns.add(item.pattern)
  if(item?.slot)recentSlots.add(item.slot)
 }
 const take=(i:Item)=>{
  selected.push(i)
  if(i.pattern)patterns.add(i.pattern)
  if(i.slot)slots.add(i.slot)
 }
 for(const priority of [...buckets.keys()].sort((a,b)=>a-b)){
  const recent:Item[]=[],repeat:Item[]=[],remaining:Item[]=[]
  const different=(i:Item)=>(!i.pattern||!patterns.has(i.pattern))&&(!i.slot||!slots.has(i.slot))
  for(const item of byTopic(buckets.get(priority)!)){
   if(item.pattern&&recentPatterns.has(item.pattern)||item.slot&&recentSlots.has(item.slot))recent.push(item)
   else if(!different(item))repeat.push(item)
   else take(item)
   if(selected.length===target)return selected
  }
  for(const item of recent){
   if(!different(item))repeat.push(item)
   else take(item)
   if(selected.length===target)return selected
  }
  // Narrow searches can legitimately match a single expression or construction.
  for(const item of repeat){
   if(!item.pattern||!patterns.has(item.pattern)||!item.slot||!slots.has(item.slot))take(item)
   else remaining.push(item)
   if(selected.length===target)return selected
  }
  for(const item of remaining){
   take(item)
   if(selected.length===target)return selected
  }
 }
 return selected
}
