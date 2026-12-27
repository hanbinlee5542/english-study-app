import './validationEvidence'
import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'
import {baseItems,loadLexicon,loadLessons} from '../src/content/bank'
import {decodeTextPack,decodeLessons} from '../src/content/lessons'
import rows from '../src/content/p02Rows'
import {check,solutions} from '../src/domain/grade'
import {type Item} from '../src/domain/model'
import {spellingPrompt} from '../src/domain/p02'
import {question,useable} from '../src/domain/plan'
import {inSense} from '../src/domain/senses'

loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
const senses=baseItems.flatMap(i=>(i.senses??[i]).map(s=>inSense(i,s.ko))).filter(i=>useable(i,'spelling'))
const groups=new Map<string,Item[]>()
for(const item of senses){
 if(!groups.has(item.ko))groups.set(item.ko,[])
 groups.get(item.ko)!.push(item)
}
const key=(id:string,ko:string)=>id+'|'+ko
const rules=new Map(rows.map(row=>[key(row[0],row[1]),row]))

it('P02 covers every shared primary gloss without changing the original keys, other tasks or clear prompts',()=>{
 expect(senses.length).toBe(11737)
 expect(rules.size).toBe(rows.length)
 let grouped=0,reviewed=0
 for(const [ko,items] of groups){
  const shared=new Set(items.map(i=>i.en)).size>1
  if(shared)grouped++
  for(const item of items){
   const id=key(item.id,ko)
   const row=rules.get(id)
   const q=question(item,'spelling',baseItems)
   if(!!row!==shared||row&&row[2]!==item.en)throw Error('Review P02 sense '+id)
   const text=spellingPrompt(item)
   if(!text||text!==(row?.[3]??ko)||row&&/[a-zA-Z_…]|\d글자/.test(text))throw Error('Review P02 display '+id)
   if(row)reviewed++
   const original=[item.en,...item.alt??[]]
   const answers=solutions(item,q)
   if(answers.join('|')!==[...original,...row?.slice(4)??[]].join('|')||
      new Set(answers).size!==answers.length||answers.some(a=>!a.trim()||a!==a.trim()))throw Error('Review P02 answers '+id)
   for(const type of ['dictate','repeat','speak'] as const){
    if(solutions(item,{...q,type}).join('|')!==original.join('|'))throw Error('Unexpected answer in '+type+' '+id)
   }
   if(q.cue!==undefined||item.ko!==ko||q.item!==item.id)throw Error('Unexpected cue or changed identity '+id)
  }
 }
 expect([grouped,reviewed]).toEqual([1108,2485])
 expect(reviewed).toBe(rows.length)
})

it.each([false,true])('P02 checks every directed pair including explicit alternatives (strict=%s)',strict=>{
 let pairs=0,allowed=0
 for(const [id,ko,,prompt,...extra] of rows){
  const group=groups.get(ko)!
  const item=group.find(i=>i.id===id)!
  const q=question(item,'spelling',baseItems)
  for(const answer of [item.en,...item.alt??[],...extra]){
   if(check(item,q,answer,strict)!=='correct')throw Error('Not accepted '+id+' '+answer)
  }
  for(const other of group){
   if(other.id===id)continue
   const same=prompt===spellingPrompt(other)
   const approved=extra.includes(other.en)
   if(same&&!approved)throw Error('Ambiguous prompt '+prompt+' '+other.en)
   if(check(item,q,other.en,strict)!==(approved?'correct':'wrong'))throw Error(id+' '+other.en+' '+prompt)
   pairs++
   if(approved)allowed++
  }
 }
 expect({pairs,allowed}).toEqual({pairs:3418,allowed:1108})
})

it('P02 separates other meanings and permits complete phrases only in the approved sense',()=>{
 for(const [ko,en,answer,wrong] of [
  ['선생님','sir','sir','teacher'],['선생님','teacher','teacher','sir'],
  ['가을','autumn','fall','fail'],['가을','fall','autumn','autum'],
  ['사과','apple','apple','apology'],['사과','apology','apology','apple'],
  ['시장','marketplace','market','mayor'],['시장','market','marketplace','mayor'],
  ['시장','mayor','mayor','marketplace'],['의존하다','depend','rely on','rely in'],
  ['원하다','would like','would like','like'],['돌보다','care','care for','care about'],
  ['타다','get','get on','burn'],['찾다','look for','search for','find'],
  ['모욕','offense','offence','insult'],['기초','basic','the basics','foundation'],
  ['세탁소','cleaner',"dry cleaner's",'laundry detergent'],
  ['전구','bulb','light bulb','light'],['빌리다','borrow','borrow','lend'],
 ]){
  const item=groups.get(ko)!.find(i=>i.en===en)!
  const q=question(item,'spelling',baseItems)
  for(const strict of [false,true]){
   expect(check(item,q,answer,strict),en).toBe('correct')
   expect(check(item,q,wrong,strict),en).toBe('wrong')
  }
 }
 const autumn=groups.get('가을')!.find(i=>i.en==='autumn')!
 const q=question(autumn,'spelling',baseItems)
 expect(check(autumn,q,'Fall')).toBe('correct')
 expect(check(autumn,q,'Fall',true)).toBe('wrong')
 expect(check({...autumn,id:'user-example'},q,'fall')).toBe('wrong')
 expect(check({...autumn,ko:'다른 뜻'},q,'fall')).toBe('wrong')
 expect(check({...autumn,en:'other'},q,'fall')).toBe('wrong')
})
