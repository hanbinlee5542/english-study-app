import type {Item} from './model'
import {canStudy} from './validation'
import {normalize} from './normalize'
import {standardizedNumbers} from './quantities'
import {similarTerms} from './relations'
import {allMeanings,inSense} from './senses'

/** Partial Fisher-Yates. Only allocate entries actually inspected. */
export function* sample<T>(input:readonly T[]){
 const indices=new Map<number,number>()
 for(let n=input.length;n>0;n--){
  const r=Math.floor(Math.random()*n)
  const pick=indices.get(r)??r
  indices.set(r,indices.get(n-1)??n-1)
  yield input[pick]
 }
}
const key=(t:string)=>normalize(t).replace(/[\s·~()∼-]+/g,'')
function phraseType(item:Item){
 if(item.pos||item.grammar)return item.pos??item.grammar
 if(/(?:다|하기)$/.test(item.ko))return '동사구'
 if(/(?:한|운|은|는)$/.test(item.ko))return '형용사'
 return '기타'
}
// Favor choices that require understanding the prompt. In a sentence drill,
// vary the object OR the sentence pattern so both kinds of cues get practice.
function optionGroups(i:Item){
 const level='L'+i.level
 if(i.level===1){
  const pos='P'+i.pos
  const grade=pos+'-'+i.grade
  return [grade+'-'+i.topic,grade,pos,level]
 }
 if(i.level===2){
  const form='F'+phraseType(i)
  return [form+'-'+i.topic,form+'-'+i.grade,form,level]
 }
 const kind=level+(/\?$/.test(i.en)?'?':'.')
 const groups=[kind+'-'+i.topic,kind,level]
 if(i.pattern)groups.unshift('M'+i.pattern)
 if(i.slot)groups.unshift(level+'-S'+i.slot)
 return groups
}
// This is a conservative check for prompts that can sound alike in a
// device voice. Keep vowels and consonants, ignoring stress and length marks.
const soundKey=(ipa?:string)=>ipa?.replace(/[ˈˌː.]/g,'')??''
function index(bank:Item[]){
 const groups=new Map<string,Item[]>()
 const sounds=new Map<string,Item[]>()
 const ambiguities=new Map<string,Set<string>>()
 function add(group:string,i:Item){
  if(!groups.has(group))groups.set(group,[])
  groups.get(group)!.push(i)
 }
 for(const i of bank){
  if(!canStudy(i))continue
  for(const group of optionGroups(i))add(group,i)
  if(i.level>2)continue
  const word=i.en.toLowerCase()
  for(const gloss of allMeanings(i)){
   const id=i.level+':'+key(gloss)
   if(!ambiguities.has(id))ambiguities.set(id,new Set())
   ambiguities.get(id)!.add(word)
  }
  if(i.level===1&&!i.id.startsWith('user-')){
    add('T'+i.grade,i)
    const seen=new Set<string>()
    for(const sense of i.senses??[i]){
      const sound=soundKey(sense.ipa)
      if(!sound||seen.has(sound))continue
      seen.add(sound)
      if(!sounds.has(sound))sounds.set(sound,[])
      sounds.get(sound)!.push(inSense(i,sense.ko))
    }
  }
 }
 return {groups,ambiguities,sounds,length:bank.length,tail:bank.at(-1)}
}
const catalogs=new WeakMap<Item[],ReturnType<typeof index>>()
function catalog(bank:Item[]){
 let out=catalogs.get(bank)
 if(!out||out.length!==bank.length||out.tail!==bank.at(-1)){
  out=index(bank)
  catalogs.set(bank,out)
 }
 return out
}

export function chooseForTest(bank:Item[],grade:number,used:Set<string>,limit=6){
 const {groups}=catalog(bank)
 for(let d=0;d<=6;d++){
  for(const g of d?[grade-d,grade+d]:[grade]){
   if(g<0||g>limit)continue
   for(const item of sample(groups.get('T'+g)??[]))if(!used.has(item.id)&&canStudy(item,'verified'))return item
  }
 }
}

export function homophones(item:Item,bank:Item[]):Item[]{
 if(item.level!==1||!item.ipa||item.id.startsWith('user-'))return []
 const matches=catalog(bank).sounds.get(soundKey(item.ipa))
 if(!matches)return []
 const forms=new Set([item.en,...(item.alt??[])].map(w=>w.toLowerCase()))
 return matches.filter(i=>i.id!==item.id&&!forms.has(i.en.toLowerCase())&&!i.alt?.some(w=>w.toLowerCase()===item.en.toLowerCase()))
}

// The device speaker sees only the spelling when playing a word. A reviewed
// example gives it context without changing the answer to a whole sentence.
export function pronunciationExample(item:Item){
 if(item.level!==1||!item.ipa||!item.example||item.id.startsWith('user-'))return
 const term=item.en.toLowerCase()
 if(!item.senses?.some(s=>s.ipa&&s.ipa!==item.ipa&&(s.en??item.en).toLowerCase()===term))return
 if(item.example.toLowerCase().split(/[^a-zà-ÿ-]+/).includes(term))return item.example
}

// Keep the dictionary tied to the chosen pronunciation. When device speech
// is involved, also guard against a different reading of the same spelling.
function possibleHomophones(item:Item,bank:Item[]){
 const others=homophones(item,bank)
 if(!pronunciationExample(item))return others
 const matches=new Set(others)
 for(const s of item.senses??[]){
  if(s.ipa===item.ipa||(s.en??item.en).toLowerCase()!==item.en.toLowerCase())continue
  for(const match of homophones(inSense(item,s.ko),bank))matches.add(match)
 }
 return [...matches]
}

export function matchingHomophone(item:Item,bank:Item[],response:string,spoken=false){
 if(item.level!==1)return
 const key=(text:string)=>spoken?standardizedNumbers(normalize(text)):normalize(text)
 const heard=key(response)
 const others=spoken?possibleHomophones(item,bank):homophones(item,bank)
 return others.find(other=>[other.en,...(other.alt??[])].some(word=>key(word)===heard))
}

export function dictationCue(item:Item,bank:Item[]){
 // Never place a Latin-script answer in the prompt, even in a mixed gloss.
 if(!pronunciationExample(item)&&!homophones(item,bank).length)return
 return [item.ko,...(item.meanings??[]),item.context,item.topic].find(v=>v&&/[가-힣]/.test(v)&&!/[a-z]/i.test(v))
}

export function pickOptions(item:Item,bank:Item[],listening=false){
 if(!item.ko.trim())return []
 const {groups}=catalog(bank)
 const order=optionGroups(item)
 if(item.level>=3&&item.pattern&&item.slot&&Math.random()<.5){
  ;[order[0],order[1]]=[order[1],order[0]]
 }
 const meanings=new Set(allMeanings(item).map(key))
 const terms=new Set([item.en,...(item.alt??[])].map(normalizeTerm))
 const choices=[item.ko]
 function normalizeTerm(v:string){return normalize(v)}
 const visited=new Set([item.id,...(similarTerms(item)??[])])
 if(listening)for(const similar of possibleHomophones(item,bank))visited.add(similar.id)
 for(const group of order){
  for(const other of sample(groups.get(group)??[])){
   if(visited.has(other.id))continue
   visited.add(other.id)
   if(other.id.startsWith('user-')&&!item.id.startsWith('user-'))continue
   const english=[other.en,...(other.alt??[])].map(normalizeTerm)
   if(english.some(v=>terms.has(v)))continue
   const aliases=allMeanings(other).map(key)
   if(aliases.some(m=>!m||meanings.has(m)))continue
   aliases.forEach(m=>meanings.add(m))
   english.forEach(v=>terms.add(v))
   for(const id of similarTerms(other)??[])visited.add(id)
   choices.push(other.ko)
   if(choices.length===4)return [...sample(choices)]
  }
 }
 return []
}

const phraseClues=new Map([
 ['phrase:there-is','문 옆에 벤치 하나가 있는 상황'],
 ['phrase:there-are','탁자에 컵 세 개가 있는 상황'],
 ['phrase:a-little','양이나 정도를 나타낼 때'],
 ['phrase:a-few','셀 수 있는 명사의 복수형 앞에 쓸 때']
])
export function spellingCue(item:Item,bank:Item[]){
 if(item.level>2)return
 const clue=item.level===2&&phraseClues.get(item.id)
 if(clue)return clue
 const words=catalog(bank).ambiguities.get(item.level+':'+key(item.ko))
 if(!words||words.size<2)return
 const target=item.en.toLowerCase()
 const others=[...words].filter(w=>w!==target&&!item.alt?.some(form=>form.toLowerCase()===w))
 if(!others.length)return
 if(item.level===2){
  const lengths=(w:string)=>w.split(/\s+/).map(part=>part.length).join(' · ')
  const same=others.filter(w=>lengths(w)===lengths(target))
  const count=target.split(/\s+/).length+'단어'
  if(!same.length)return count+' ('+lengths(target)+'글자)'
  const first=target.split(/\s+/).map((w,i)=>{
   const n=same.some(s=>s.split(/\s+/)[i]!==w)?1:0
   return w.slice(0,n)+'_'.repeat(w.length-n)
  }).join(' ')
  return count+' · '+first
 }
 let n=0
 while(n<target.length-1&&others.some(w=>w.length===target.length&&w.slice(0,n)===target.slice(0,n)))n++
 if(!n)return target.length+'글자'
 return item.en.slice(0,n)+'… · '+target.length+'글자'
}
