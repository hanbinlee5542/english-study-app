import type {Item,Sense} from '../domain/model'
import source from './subtopics.txt?raw'

export type Subtopic={
 key:string
 parent:string
 label:string
 slots:Set<string>
 items:Map<string,Set<string>>
}

// Reuse the existing topic preference so an endless set keeps its original scope.
export const subtopics=new Map<string,Subtopic>()
const byWord=new Map<string,Subtopic[]>()
let current:Subtopic|undefined
for(const line of source.split(/\r?\n/)){
 if(!line.trim()||line.startsWith('#'))continue
 const [kind,content]=line.split('|')
 if(kind.startsWith('@')){
  const parent=kind.slice(1),key=parent+'/'+content
  if(!parent||!content||subtopics.has(key))throw Error('Invalid topic '+key)
  current={parent,key,label:content,slots:new Set(),items:new Map()}
  subtopics.set(key,current)
  continue
 }
 if(!current||!content||!['단어','문구','항목'].includes(kind))throw Error('Invalid subtopic line '+line)
 for(const entry of content.split(' ')){
  if(kind==='문구'){
   current.slots.add(entry)
   continue
  }
  const word=kind==='단어'
  const [term,glosses]=entry.split('=')
  const id=word?'base-'+term:term
  if(!term||current.items.has(id))throw Error('Duplicate subtopic term '+id+' in '+current.key)
  current.items.set(id,new Set(glosses?glosses.replaceAll('_',' ').split(','):[]))
  if(word){
   const groups=byWord.get(id)??[]
   groups.push(current)
   byWord.set(id,groups)
  }
 }
}

export function inSubtopic(group:Subtopic,item:Item,sense:Item|Sense){
 if(item.slot&&item.id.startsWith('drill:')&&group.slots.has(item.slot))return true
 const meanings=group.items.get(item.id)
 if(!meanings)return false
 // If a new sense is added later, require a review before showing it in a set.
 return item.senses?.length?meanings.has(sense.ko):!meanings.size||meanings.has(sense.ko)
}

// A café order also belongs under food. Do not change the primary topic,
// and keep unrelated senses (such as giving a command) out of that category.
export function indexWordTopics(item:Item){
 const groups=byWord.get(item.id)
 if(!groups)return
 for(const sense of item.senses??[item]){
  for(const group of groups){
   if(!inSubtopic(group,item,sense)||group.parent===sense.topic||sense.topics?.includes(group.parent))continue
   sense.topics=[...(sense.topics??[sense.topic]),group.parent]
  }
 }
 if(item.senses?.length)item.topics=item.senses[0].topics
}
