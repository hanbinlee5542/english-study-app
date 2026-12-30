import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'
import {parsePlacements,parseStarter} from '../src/content/starterRules'
import {introPairs} from '../src/content/intro'
import {baseItems as bank,loadLexicon,loadLessons} from '../src/content/bank'
import {decodeLessons,decodeTextPack} from '../src/content/lessons'
import {sentenceReading} from '../src/content/reading'
import {inSense} from '../src/domain/senses'
import {initialConfig} from '../src/domain/model'
import {check,solutions} from '../src/domain/grade'
import {question,plan,filterItems,suggested} from '../src/domain/plan'
import {promotionFor} from '../src/domain/promotion'
import {buildProgress} from '../src/domain/progress'
import {materialState} from '../src/domain/validation'

loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
const text=readFileSync('content/starter/intro.txt','utf8')
const fresh=bank.filter(i=>i.id.startsWith('base-intro-'))
const progress=buildProgress({})
const course=(level:number)=>promotionFor(bank,progress,level,null,0).current

it('requires a complete pair, safe keys, a literal example and one stable lesson ID for each side',()=>{
 const first='@1 3 일상\nGood morning|좋은 아침|Good morning, Mom!|엄마, 좋은 아침이에요!|아침에 하는 인사예요.|인사'
 const second='\nGood morning sentence|인사말|Good morning sentence!|인사말이에요!|인사할 때 써요.|인사'
 for(const s of [first+second,first+'\n'+first,first.replace('Good morning,','Hi,'),first.replace('Mom!','Mom'),first.replace('@1 3','@1 8')])
  expect(()=>introPairs(s)).toThrow()
 expect(fresh.map(i=>i.id)).toEqual(introPairs(text).map(i=>i.id))
 expect(new Set(fresh.map(i=>i.id)).size).toBe(420)
 for(let n=0;n<fresh.length;n+=2){
  const phrase=fresh[n],sentence=fresh[n+1]
  expect(phrase).toMatchObject({level:2,grade:0,priorGrade:null,example:sentence.en,exampleKo:sentence.ko})
  expect(sentence).toMatchObject({grade:0,priorGrade:null,tip:phrase.tip,grammar:phrase.grammar,band:phrase.band})
  expect([3,4]).toContain(sentence.level)
 }
})

it('offers registered answers in the real question types without an unintended higher grade or microphone',()=>{
 for(const item of fresh){
  expect(materialState(item)).toBe('verified')
  for(const type of suggested(item.level)){
   const q=question(item,type,fresh,0,undefined,undefined,'verified')
   const answers=solutions(item,q)
   expect(answers.length).toBeGreaterThan(0)
   if(type==='listen'||type==='choice'){
    expect(q.choices).toContain(item.ko)
    expect(q.choices).toHaveLength(4)
   }else if(type==='order'){
    expect(q.words.length).toBeGreaterThan(1)
   }else if(type!=='blank'){
    expect(answers[0]).toBe(item.en)
   }
   for(const answer of answers){
    expect(check(item,q,answer),item.en+' · '+type).toBe('correct')
    expect(check(item,q,answer,true),item.en+' · '+answer).toBe('correct')
   }
  }
 }
},30000)

it('uses concrete everyday meanings and starts each introductory step with the easier material',()=>{
 const words=[...course(1).units.values()]
 const first=words.filter(i=>(i.band??1)===1)
 expect(first).toHaveLength(100)
 expect(first.filter(i=>!i.example||i.example.split(/\s+/).length>6).map(i=>i.example))
  .toEqual(["There's a small bed in my room."])
 for(const [en,ko] of [['soft','부드러운'],['bingo','빙고 게임'],['webtoon','웹툰'],['jump','뛰어오르다']])
  expect(words.some(i=>i.en===en&&i.ko===ko),en).toBe(true)
 for(const en of ['glue','chick','hen','van','neighbor','whose','theirs','ours','favorite','correct','fifth'])
  expect(words.some(i=>i.en===en),en).toBe(false)
 for(const [level,size,min] of [[1,773,232],[2,233,70],[3,321,97],[4,112,34]]){
  const r=course(level)
  expect(r.units.size).toBe(size)
  expect(r.required).toBe(size)
  expect(r.areas.map(a=>a.minimum)).toEqual(Array(r.areas.length).fill(min))
  const scope={...initialConfig,level,grade:0,autoGrade:true,access:'verified' as const,types:suggested(level)}
  const rows=plan({bank,pool:filterItems(bank,scope),scope,types:scope.types,progress,size:10,grade:0,ratio:-1,meta:{}}).rows
  expect(rows).toHaveLength(10)
  expect(rows.every(({item})=>item.grade===0&&(item.band??(level===1?1:2))===(level===4?2:1))).toBe(true)
 }
})

it('teaches in-context meanings while keeping free combinations available word by word',()=>{
 for(const [en,short,long] of [['helmet','Put on','헬멧을 쓰다'],['seed','plant','심다'],['paw','lifts','들어 올리다']]){
  const word=bank.find(i=>i.en===en&&i.level===1)!
  const item=inSense(word,word.ko)
  expect(sentenceReading(item,item.example!).notes).toContainEqual({short,long})
 }
 const ball=fresh.find(i=>i.en==='a red ball')!
 const tokens=sentenceReading(ball,ball.en).links.map(l=>l.token)
 expect(tokens).toContain('red')
 expect(tokens).toContain('ball')
})

it('applies each reviewed placement to its own meaning and keeps the 114 additions distinct',()=>{
 const moves=parsePlacements(readFileSync('content/starter/regraded.txt','utf8'),true)
 const added=parseStarter(readFileSync('content/starter/new-recall.txt','utf8'))
 const records=promotionFor(bank,progress,1,null,0).records
 const words=new Map(bank.filter(i=>i.level===1).flatMap(i=>(i.senses??[i]).map(s=>[i.id+'|'+s.ko,inSense(i,s.ko)] as const)))
 expect(moves.size).toBe(1201)
 expect([...moves.values()].filter(m=>m.from!==m.grade)).toHaveLength(981)
 for(const [key,m] of moves){
  expect(words.get(key),key).toMatchObject({grade:m.grade,band:m.band})
 }
 expect(new Set(added.map(i=>i.en.toLowerCase())).size).toBe(114)
 expect(records.map(r=>added.filter(i=>i.grade===r.grade).length)).toEqual([4,15,49,39,7,0,0])
 for(const a of added){
  const key='base-'+a.en.toLowerCase()+'|'+a.ko
  const item=records[a.grade].units.get(key)!
  expect(item,key).toMatchObject({example:a.example,exampleKo:a.exampleKo,priorGrade:null})
  expect(item.ipa).toBeTruthy()
  expect(check(item,question(item,'spelling',bank),a.en)).toBe('correct')
 }
 for(const answer of ['catnap','a short nap']){
  for(const term of ['a short nap','catnap']){
   const item=bank.find(i=>i.en===term)!
   expect(check(item,question(item,'spelling',bank),answer)).toBe('correct')
  }
 }
 for(const bad of ['jump|뛰어오르다|0|2|3','a|한|6|7|3','a|한|4|3|1','b|나|2|1|4'])
  expect(()=>parsePlacements(bad,true)).toThrow()
})
