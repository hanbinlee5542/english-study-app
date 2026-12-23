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
// Keep the planning examples comparable across levels. A filtered preview
// always comes from the active pool and never from the questions about to start.
const stepExamples=[
 'coffee','a cup of coffee','I like coffee.','I drink coffee every morning.',
 'I usually drink coffee before work.','I skipped coffee today because I was late.',
 'I left home too late to make coffee, so I bought a cup on my way to work.',
 'Although I usually make coffee at home, I stopped at a café this morning because I had run out of beans.'
]

export function exampleForSet(pool:Item[],selected:{item:Item}[],target:number,compareLevels=false){
 if(!selected.length||selected.length>=pool.length)return
 const hidden=new Set<string>()
 for(const {item} of selected){
  hidden.add(item.id)
  for(const answer of [item.en,...(item.alt??[])])hidden.add(answer.toLowerCase())
 }
 let best:Item|undefined
 let score=Infinity
 for(const item of pool){
  if(item.id.startsWith('user-')||hidden.has(item.id)||hidden.has(item.en.toLowerCase()))continue
  const reference=stepExamples[item.level-1]
  if(compareLevels&&item.en===reference)return item
  const distance=Math.abs(item.grade-target)
  const rating=distance*10+(item.en===reference?0:item.en==='inevitable'?1:item.id.startsWith('base-')?2:3)
  if(rating<score){best=item;score=rating}
 }
 return best
}
