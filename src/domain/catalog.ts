import type {Item} from './model'
import {normalize} from './grade'
import {similarTerms} from './relations'
import {allMeanings} from './senses'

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
const key=(t:string)=>normalize(t).replace(/[\s·~()~～-]+/g,'')
function index(bank:Item[]){
 const groups=new Map<string,Item[]>()
 const ambiguities=new Map<string,Set<string>>()
 function add(group:string,i:Item){
  if(!groups.has(group))groups.set(group,[])
  groups.get(group)!.push(i)
 }
 for(const i of bank){
  if(!i.ko.trim())continue
  add('L'+i.level,i)
  if(i.level!==1)continue
  const word=i.en.toLowerCase()
  for(const gloss of allMeanings(i)){
   const id=key(gloss)
   if(!ambiguities.has(id))ambiguities.set(id,new Set())
   ambiguities.get(id)!.add(word)
  }
  add('P'+i.pos,i)
  add('G'+i.grade+'-'+i.pos,i)
  if(!i.id.startsWith('user-'))add('T'+i.grade,i)
 }
 return {groups,ambiguities,length:bank.length,tail:bank.at(-1)}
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

export function chooseForTest(bank:Item[],grade:number,used:Set<string>){
 const {groups}=catalog(bank)
 for(let d=0;d<=6;d++){
  for(const g of d?[grade-d,grade+d]:[grade]){
   for(const item of sample(groups.get('T'+g)??[]))if(!used.has(item.id))return item
  }
 }
}

export function pickOptions(item:Item,bank:Item[]){
 if(!item.ko.trim())return []
 const {groups}=catalog(bank)
 const order=item.level===1?['G'+item.grade+'-'+item.pos,'P'+item.pos,'L1']:['L'+item.level]
 const meanings=new Set(allMeanings(item).map(key))
 const terms=new Set([item.en,...(item.alt??[])].map(normalizeTerm))
 const choices=[item.ko]
 function normalizeTerm(v:string){return normalize(v)}
 const visited=new Set([item.id,...(similarTerms(item)??[])])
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

export function spellingCue(item:Item,bank:Item[]){
 if(item.level!==1)return
 const words=catalog(bank).ambiguities.get(key(item.ko))
 if(!words||words.size<2)return
 const target=item.en.toLowerCase()
 const others=[...words].filter(w=>w!==target)
 let n=0
 while(n<target.length-1&&others.some(w=>w.length===target.length&&w.slice(0,n)===target.slice(0,n)))n++
 if(!n)return target.length+'글자'
 return item.en.slice(0,n)+'… · '+target.length+'글자'
}
