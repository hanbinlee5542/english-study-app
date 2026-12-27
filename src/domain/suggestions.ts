import { grades, levels, type Config, type Item, type Profile } from './model'
import {subtopics} from '../content/subtopics'
import { filterItems, useable } from './plan'

export type Suggestion = {
  label: string
  change: {grade:number} | {level:number} | {topic:string} | {query:''} | {queryExact:false}
  count: number
}

// A suggestion changes one condition and never changes the question types. Verify its
// item count using the same sense-aware filter that will run after the learner selects it.
export function suggestChanges(bank:Item[], config:Config, available:number,meta?:Profile['meta']):Suggestion[] {
  const {level,grade,size,types,query,topic}=config
  if(available>=(size||1))return []
  const current=bank.filter(item=>item.level===level)
  const out:Suggestion[]=[]
  function candidate(label:string,change:Suggestion['change']) {
    const pool=filterItems('level' in change?bank:current,{...config,...change},meta)
    if(pool.length<=available||!types.every(t=>pool.some(i=>useable(i,t))))return
    const count=size?Math.min(size,pool.length):pool.length
    return {label,change,count}
  }
  function near(start:number,min:number,max:number,tryAt:(n:number)=>Suggestion|undefined){
    let best:Suggestion|undefined
    for(let distance=1;distance<=max-min;distance++){
      for(const n of [start-distance,start+distance]){
        if(n<min||n>max)continue
        const suggestion=tryAt(n)
        if(suggestion&&(!best||suggestion.count>best.count))best=suggestion
        if(best&&(!size||best.count===size))return best
      }
    }
    return best
  }
  const add=(suggestion?:Suggestion)=>{if(suggestion)out.push(suggestion)}
  if(query.trim()&&config.queryExact)add(candidate('예문까지 검색',{queryExact:false}))
  if(grade!==null)add(near(grade,0,grades.length-1,g=>candidate('어휘 '+grades[g],{grade:g})))
  const group=subtopics.get(topic)
  if(group)add(candidate(group.parent+' 전체',{topic:group.parent}))
  if(topic&&(!group||!out.some(s=>'topic' in s.change)))add(candidate('모든 주제',{topic:''}))
  if(!out.length||query.trim())add(near(level,1,levels.length,n=>candidate('Lv. '+n+' '+levels[n-1],{level:n})))
  if(query.trim()&&out.length<2)add(candidate('검색어 지우기',{query:''}))
  return out.slice(0,2)
}
