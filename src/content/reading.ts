import type {Item} from '../domain/model'
import {inSense} from '../domain/senses'
import {contractions} from '../domain/grade'
import {decadeRange,measureModifier} from '../domain/quantities'
import {actionFor,adjectiveAt,expressionAt} from './anchors'
import {auxiliaryAt} from './auxiliaries'
import {formCandidates,pairedSpelling,findWord} from './forms'
import cues from './reading-cues.txt?raw'
import patternCues from './pattern-cues.txt?raw'
import slotCues from './slot-cues.txt?raw'

type ReadingCue={lemma:string,gloss:string}
function readAssignments(source:string){
 const rules=new Map<string,Map<string,ReadingCue>>()
 for(const line of source.split(/\r?\n/)){
  if(!line.trim()||line.startsWith('#'))continue
  const [lemma,form,gloss,names]=line.split('|')
  for(const name of names.split(' ')){
   const byWord=rules.get(name)??new Map<string,ReadingCue>()
   if(!lemma||!form||!gloss||!name||byWord.has(form))throw Error('Invalid word sense in '+line)
   byWord.set(form,{lemma,gloss})
   rules.set(name,byWord)
  }
 }
 return rules
}
// The sentence frame and its inserted phrase may each clarify a different word.
export const patternRules=readAssignments(patternCues)
export const slotRules=readAssignments(slotCues)

type Rule={gloss:string,before:string[][],after:string[][]}
const rules=new Map<string,Rule[]>()
export const cueEntries:{lemma:string,gloss:string}[]=[]
for(const line of cues.split(/\r?\n/)){
 if(!line.trim()||line.startsWith('#'))continue
 const [lemma,gloss,examples]=line.split('|')
 cueEntries.push({lemma,gloss})
 if(!rules.has(lemma))rules.set(lemma,[])
 for(const expression of examples.split(';')){
   const tokens=expression.trim().split(/ +/).map(token=>token.split('/'))
   const mark=tokens.findIndex(options=>options[0]==='@')
   if(mark<0||tokens.length===1)throw Error('Invalid dictionary context '+expression)
   rules.get(lemma)!.push({gloss,before:tokens.slice(0,mark),after:tokens.slice(mark+1)})
 }
}

// Prefer an exact context like "where can I check my bag" to a generic
// "I check". Preserve editorial order for rules of the same length.
for(const group of rules.values()){
 group.sort((a,b)=>b.before.length+b.after.length-a.before.length-a.after.length)
}

export function tokensOf(text:string){
 return text.trim().split(/\s+/).map(raw=>{
   const word=raw.replaceAll('’',"'")
   if(/^\D{0,2}\d/.test(word)){
    const number=word.replace(/^[("“']+/,'').replace(/[^a-z]+$/i,'')
    if(measureModifier(number)||/^\d{1,3}0s$/.test(number))return number
   }
   return word.replace(/^[^a-zA-ZÀ-ÿ]+|[^a-zA-ZÀ-ÿ]+$/g,'')
 })
}
const fixedNotes=new Map([
 ['South Korea','대한민국'],['South America','남아메리카'],['North America','북아메리카'],['New York','뉴욕'],
 ['Morse code','모스 부호'],['Korea','한국'],['Seoul','서울'],['Busan','부산'],['Canada','캐나다'],
 ['Boston','보스턴'],['Chicago','시카고'],['Denver','덴버'],['Seattle','시애틀'],['Texas','텍사스'],
 ['Japan','일본'],['India','인도'],['Singapore','싱가포르'],['Italy','이탈리아'],['Rome','로마'],['London','런던'],['Oxford','옥스퍼드'],['Paris','파리'],
 ['Mia','미아 (이름)'],['Mina','미나 (이름)'],['Kim','김 (성)'],["o'clock",'시각을 나타내는 ~시'],
 ['cannot','~할 수 없다 · can의 부정형']
])
// Match longer names together, without offering Korea again for South Korea.
const fixedPattern=new RegExp('\\b(?:'+[...fixedNotes.keys()].join('|')+')\\b','g')
export function notation(text:string){
 const notes=contractions(text)
 for(const short of new Set(text.match(/\b[1-9]\d\d0s\b/g)))notes.push({short,long:short.slice(0,4)+'년대'})
 if(text.includes('-'))for(const short of new Set(tokensOf(text))){
  const match=measureModifier(short)
  if(match)notes.push({short,long:match.label})
 }
 for(const short of new Set(text.match(fixedPattern)))notes.push({short,long:fixedNotes.get(short)!})
 return notes
}
function fits(expected:string[][],words:string[],start:number){
 return expected.every((options,n)=>{
  const position=start+n
  if(position<0)return options.includes('^')
  if(position>=words.length)return options.includes('$')
  if(options.includes(':duration')){
    const unit=measureModifier(words[position])?.unit
    if(unit==='minute'||unit==='hour')return true
  }
  if(options.includes(':digits')&&measureModifier(words[position])?.unit==='digit')return true
  return options.includes(words[position])||options.includes('*')
 })
}
function byCue(candidates:Item[],words:string[],index:number){
 for(const lemma of new Set(candidates.map(i=>i.en.toLowerCase()))){
  for(const rule of rules.get(lemma)??[]){
   if(!fits(rule.before,words,index-rule.before.length)||!fits(rule.after,words,index+1))continue
   const selected=candidates.find(i=>i.ko===rule.gloss&&i.en.toLowerCase()===lemma)
   if(selected)return selected
  }
 }
}

// A slot identifies the adjective even when it is also a past participle.
// Only these reviewed cases have several adjectival senses in the same topic.
const stateGlosses:Record<string,string>={anxious:'불안한',cool:'서늘한',gray:'흐린'}
function inState(item:Item,word:string,candidates:Item[]){
 const adjectives=candidates.filter(i=>i.en===word&&i.pos==='형용사')
 if(adjectives.length===1)return adjectives[0]
 const relevant=adjectives.filter(i=>i.topic===item.topic||i.topics?.includes(item.topic))
 return relevant.length===1?relevant[0]:relevant.find(i=>i.ko===stateGlosses[word])
}

export type WordLink={item:Item,token:string,ambiguous:boolean,choices?:Item[],grammar?:string}
export function wordLinks(item:Item):WordLink[]{
 if(item.level===1)return []
 const action=actionFor(item)
 const {pattern,slot}=item
 const reviewed=pattern&&slot&&item.id==='drill:'+pattern+':'+slot
 const fixed=reviewed?patternRules.get(pattern):undefined
 const inserted=reviewed?slotRules.get(slot):undefined
 const raw=tokensOf(item.en)
 const question=item.en.trimEnd().endsWith('?')
 // Numbers can disambiguate a following word without becoming dictionary links.
 const original=raw.includes('')?item.en.trim().split(/\s+/):[]
 const words=raw.map((w,index)=>!w&&/^[+-]?\d+(?:[.,]\d+)?[°,.?!]?$/.test(original[index])?'#':w.toLowerCase())
 const notes=notation(item.en)
 const other=new Set(notes.map(note=>note.short))
 const expanded=new Map(notes.filter(note=>note.short.includes("'")).map(note=>[note.short,note.long]))
 const result=new Map<string,WordLink>()
 function add(word:Item,token:string,choices?:Item[]){
  const key=choices?'?'+token.toLowerCase():word.id+'|'+word.ko
  if(!result.has(key))result.set(key,{item:word,token,ambiguous:!!choices,choices})
 }
 let particle=-1,helper=-1
 for(let index=0;index<words.length;index++){
  if(index===particle)continue
  const word=words[index]
  if(!word)continue
  const token=raw[index]
  const phrase=expressionAt(words,index)
  const overlapsVerb=phrase&&action&&!action.skip&&index<=action.offset&&index+phrase.parts.length>action.offset
  if(phrase&&!overlapsVerb){
   if(phrase.entry.id!==item.id){
    const entry=phrase.entry
    const spelling=raw.slice(index,index+phrase.parts.length).join(' ')
    if(entry.senses){
     const choices=entry.senses.map(s=>inSense(entry,s.ko))
     const context=[...words.slice(0,index),entry.en,...words.slice(index+phrase.parts.length)]
     const selected=phrase.separated&&phrase.gloss?choices.find(i=>i.ko===phrase.gloss):byCue(choices,context,index)
     add(selected??choices[0],spelling,selected?undefined:choices)
    }else add(entry,spelling)
   }
   if(phrase.separated)particle=index+phrase.parts.length-1
   else index+=phrase.parts.length-1
   continue
  }
  if(action&&index>=action.offset&&index<action.offset+action.skip)continue
  if(index===helper)continue
  if(index!==action?.offset){
   const role=auxiliaryAt(words,index,expanded.get(token),question)
   if(role){
    const entry=findWord(role.lemma)
    if(entry){
     const cue=raw.slice(role.start??index,role.end+1).join(' ')
     const key='!'+role.name+'|'+cue.toLowerCase()
     result.set(key,{item:entry,token:cue,ambiguous:false,grammar:role.name})
     helper=role.skip??-1
     continue
    }
   }
  }
  const modifier=measureModifier(word)
  if(modifier){
   const entry=findWord(modifier.unit)
   if(entry)result.set('!measure|'+word,{item:entry,token,ambiguous:false,grammar:'복합 형용사'})
   continue
  }
  if(other.has(token)||other.has(token+' '+raw[index+1])||other.has(raw[index-1]+' '+token))continue
  const pair=pairedSpelling(word,words[index+1])
  if(pair&&(!action||action.offset!==index&&action.offset!==index+1)){
   add(pair,token+' '+raw[++index])
   continue
  }
  const range=decadeRange(words,index)
  const candidates=formCandidates(range?.lemma??word)
  if(!candidates.length)continue
  if(action&&index===action.offset){
   const lemma=action.phrase.split(' ')[0]
   const verbs=candidates.filter(i=>i.pos==='동사'&&i.en===lemma&&(!action.sense||i.ko===action.sense))
   if(verbs.length===1){add(verbs[0],token);continue}
  }
  if(candidates.length===1){add(candidates[0],token);continue}
  const adjective=adjectiveAt(item,index)===word?inState(item,word,candidates):undefined
  // Never assume a repeated token in the frame means the same thing as the inserted one.
  const rule=fixed?.get(word)??(inserted?.has(word)&&words.indexOf(word)===words.lastIndexOf(word)?inserted.get(word):undefined)
  const sense=rule?candidates.find(i=>i.en===rule.lemma&&i.ko===rule.gloss):undefined
  const selected=adjective??sense??(range?candidates.find(i=>i.ko===range.gloss):byCue(candidates,words,index))
  if(selected){add(selected,token);continue}
  // Ambiguous spellings stay explorable without presenting a guessed translation.
  add(candidates[0],token,candidates)
 }
 return [...result.values()]
}
// Example sentences and alternative answers can use a completely different
// construction from the target. Read them without the original drill's slots.
export function sentenceReading(item:Item,en:string){
 const links=wordLinks({...item,level:3,pattern:undefined,en}).filter(link=>
  link.grammar||link.item.id!==item.id&&!link.choices?.some(choice=>choice.id===item.id)
 )
 return {links,notes:notation(en)}
}
