import type {Item} from '../domain/model'
import {indexStudyForms} from '../domain/search'

type Action={offset:number,phrase:string,sense?:string,skip:number}
const actions=new WeakMap<Item,Action>()
export function setAction(item:Item,action:Action){actions.set(item,action)}
const phrases=new Map<string,Item>()
const phraseForms=new WeakMap<Item,string[]>()
export const formsForPhrase=(item:Item)=>phraseForms.get(item)
export function setPhraseForms(item:Item,forms:string[]){
 phraseForms.set(item,forms)
 for(const entry of item.senses??[item])indexStudyForms(entry,forms)
}
export type Match={entry:Item,parts:string[],separated?:boolean,gloss?:string}
const expressionIndex=new Map<string,Match[]>()
export const phraseMatches=(word:string)=>expressionIndex.get(word)
// These common sequences are not fixed expressions before a countable noun
// ("a little café") or when "right" identifies the correct choice.
const smallThings=new Set('boy girl baby kid child dog cat bird puppy kitten brother sister cafe café restaurant town village shop store park house cabin hotel room garden boat bug stream frog car box book bag bottle table chair problem gift island'.split(' '))
const correctChoices=new Set('line bus train platform flight ferry route road page floor team list website form channel day date'.split(' '))
const takeoutItems=new Set('coffee tea bagel soda order food drink drinks meal brew cappuccino chocolate espresso honey lemonade milkshake latte americano bowl bread brownie burger burrito cake cheese cheeseburger cheesecake cider cookie cream croissant curry dinner dumplings fries fruit juice milk muffin noodles omelet parfait pie pizza platter potato punch ramen rice rings roll salad sampler sandwich scone shake smoothie soup spaghetti taco tart toast vegetables water wrap'.split(' '))
function takeout(words:string[],i:number){
 if(words[i+2]&&words[i+2]!=='please')return false
 if(!i||takeoutItems.has(words[i-1]))return true
 // A chance to go and a request to pack a meal have different meanings.
 return ['get','have','take','order','like'].includes(words[i-2])&&['this','that','these','those','it','them'].includes(words[i-1])
}
export function adjacentExpression(words:string[],index:number){
 return phraseMatches(words[index])?.find(({entry,parts})=>{
  if(!parts.every((word,n)=>word===words[index+n]))return false
  if(index===0&&parts.length===words.length)return true
  const next=words[index+parts.length]
  // In "Does this bus stop ...?", stop is the verb. In "the bus
  // stop near school" it belongs to the noun phrase.
  if(entry.en==='bus stop'&&['does','did','will','can'].includes(words[index-2])&&['this','that','the','our','my'].includes(words[index-1])&&['at','here','there'].includes(next))return false
  if(entry.en==='there is'&&['everyone','everybody','anyone','someone','getting'].includes(words[index-1]))return false
  // Here "picked up" means bought, outside the three dictionary readings.
  if(entry.en==='pick up'&&words.slice(index+parts.length,index+parts.length+2).join(' ')==='a pastry')return false
  if(entry.en==='a little'&&smallThings.has(next))return false
  if(entry.en==='on the right'&&correctChoices.has(next))return false
  if(entry.en==='get off'&&words[index-1]==='fish'&&next==='the'&&words[index+3]==='hook')return false
  if(entry.en==='to go'&&!takeout(words,index))return false
  if(entry.en==='after that'&&next&&!['i','we','you','he','she','it','they',"i'll","we'll","let's"].includes(next))return false
  if(entry.en==='find time'&&next==='travel')return false
  if(entry.en==='no longer'&&next==='than')return false
  if(entry.en==='on my own'&&['terms','phone','computer','time','birthday','account','page','desk','screen'].includes(next))return false
  if(entry.en==='head out'&&['my','your','his','her','its','their','our'].includes(words[index-1]))return false
  if(entry.en==='focus on'&&['the','a','our','my','new','more'].includes(words[index-1]))return false
  if(['turn into','turn out','look through','rest on','bring forward'].includes(entry.en)){
   const noun=['the','a','an','my','our','your','his','her','this','that','one'].includes(next)?words[index+parts.length+1]:next
   if(entry.en==='turn into'&&['street','road','alley','driveway','lane','parking'].includes(noun))return false
   if(entry.en==='turn out'&&['light','lights','lamp','lamps'].includes(noun))return false
   if(entry.en==='look through'&&['window','glass','door','hole','lens','telescope','microscope','binoculars'].includes(noun))return false
   if(entry.en==='rest on'&&!['assumption','assumptions','idea','claim','evidence','premise','fact','principle','theory','decision','ability','support','shoulders'].includes(noun))return false
   if(entry.en==='bring forward'&&['evidence','witness','argument','proposal','ideas'].includes(noun))return false
  }
  return true
 })
}
export const actionFor=(item:Item)=>actions.get(item)
export function phraseFor(item:Item){
 const action=actions.get(item)
 return item.level>2&&action?phrases.get(action.phrase):undefined
}
export function indexPhrases(bank:Item[]){
 phrases.clear()
 expressionIndex.clear()
 for(const item of bank){
   if(item.level!==2)continue
   phrases.set(item.en,item)
   // A free combination such as "a red ball" still has three separate
   // dictionary links, even when it has its own introductory exercise.
   if(item.pattern||item.id.startsWith('base-intro-'))continue
   for(const spelling of [item.en,...(phraseForms.get(item)??[])]){
    const parts=spelling.toLowerCase().replaceAll('’',"'").split(' ')
    if(!expressionIndex.has(parts[0]))expressionIndex.set(parts[0],[])
    expressionIndex.get(parts[0])!.push({entry:item,parts})
   }
 }
 for(const matches of expressionIndex.values())matches.sort((a,b)=>b.parts.length-a.parts.length)
 // Pair a short expression with a complete sentence from the same situation.
 const examples=new Map<Item,Item>()
 // Pair nonverbal expressions with an existing short sentence only
 // when the situation, grade and expression itself all match.
 const prompts=new Map([['order-please','order-phrase'],['way-meet','way-near'],['travel-can','travel-phrase']])
 const forms=new Set(prompts.values())
 const bySlot=new Map(bank.filter(i=>i.pattern&&forms.has(i.pattern)&&i.slot).map(i=>[i.pattern+':'+i.slot,i]))
 for(const sentence of bank){
   const pattern=sentence.pattern&&prompts.get(sentence.pattern)
   const paired=pattern?bySlot.get(pattern+':'+sentence.slot):undefined
   const phrase=paired&&paired.grade===sentence.grade&&sentence.en.toLowerCase().includes(paired.en.toLowerCase())?paired:phraseFor(sentence)
   if(!phrase||phrase.example||sentence.level>5)continue
   const previous=examples.get(phrase)
   if(!previous||sentence.level<previous.level||sentence.level===previous.level&&sentence.en.length<previous.en.length)examples.set(phrase,sentence)
 }
 for(const [phrase,sentence] of examples){
   phrase.example=sentence.en
   phrase.exampleKo=sentence.ko
 }
}
