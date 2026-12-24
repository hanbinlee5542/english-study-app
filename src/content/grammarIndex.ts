import type {Item} from '../domain/model'
import {measureModifier} from '../domain/quantities'

export type GrammarEntry=[title:string,structure:string,description:string,example:string,translation:string]
export type TopicLink={topic:string,pos:string,en:string,ko?:string}

// Match classroom notation ("too … to") separately from continuous phrases ("so that").
export function searchKey(value:string){
 return value.toLowerCase().replace(/[‘’]/g,"'").replace(/(?:\.{2,}|[~～…])+/g,'…').replace(/\s+/g,'')
}
export function indexGrammar(grammar:GrammarEntry[],wordTopics:TopicLink[],patterns:Map<string,string>){
 const grammarIndex=new Map(grammar.map(entry=>[entry[0],entry]))
 function grammarFor(item:Item){
  if(item.grammar)return item.grammar
  const pos=item.level===2&&(item.id.startsWith('phrase:')||item.id.startsWith('base-'))?'표현':
     item.level===1&&item.id.startsWith('base-')?item.pos:undefined
  if(!pos)return
  const en=item.en.toLowerCase()
  return wordTopics.find(link=>link.en===en&&link.pos===pos&&(!link.ko||link.ko===item.ko))?.topic
 }

 const searchable=grammar.map(row=>({row,key:searchKey(row.join(' '))}))
 function searchGrammar(query:string){
  const term=searchKey(query)
  if(!term)return grammar
  const pattern=measureModifier(term)?'복합 형용사':patterns.get(term)
  const topics=new Set(wordTopics.filter(link=>searchKey(link.en)===term).map(link=>link.topic))
  const singleWord=/^[a-z]+$/.test(term)&&topics.size?new RegExp('\\b'+term+'\\b','i'):undefined
  const matches:GrammarEntry[]=[],others:GrammarEntry[]=[]
  for(const {row,key} of searchable){
    if(row[0]===pattern||searchKey(row[0])===term)matches.unshift(row)
    else if(topics.has(row[0]))matches.push(row)
    else if(singleWord?singleWord.test(row.join(' ')):key.includes(term))others.push(row)
  }
  return [...matches,...others]
 }
 return {grammarFor,grammarIndex,searchGrammar}
}
