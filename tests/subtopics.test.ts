import {expect,it} from 'vitest'
import {readFileSync} from 'node:fs'
import {baseItems,loadLexicon,loadLessons} from '../src/content/bank'
import {decodeLessons} from '../src/content/lessons'
import {subtopics} from '../src/content/subtopics'
import {emptyMeta,initialConfig,initialProfile,profileSchema,topics,type Config,type Item} from '../src/domain/model'
import {filterItems,plan,question} from '../src/domain/plan'
import {buildProgress} from '../src/domain/progress'
import {begin,setSession,submit,next,edit,askedItem} from '../src/domain/session'
import {forTopic,matchingSenses} from '../src/domain/senses'
import {suggestChanges} from '../src/domain/suggestions'

loadLexicon(readFileSync('public/data/words.tsv','utf8'))
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
const index=new Map(baseItems.map(i=>[i.id,i]))
const soccer={...initialConfig,topic:'취미/축구'}

it('L04, C02 checks the words, reviewed senses, phrases and lesson slots of every subtopic',()=>{
 const errors:string[]=[]
 expect(subtopics.size).toBeGreaterThanOrEqual(48)
 expect(new Set([...subtopics.values()].map(g=>g.parent))).toEqual(new Set(topics))
 const slots=new Map<string,Item[]>()
 for(const i of baseItems)if(i.slot){
  const list=slots.get(i.slot)??[]
  list.push(i)
  slots.set(i.slot,list)
 }
 for(const g of subtopics.values()){
  expect(topics).toContain(g.parent)
  const scope={...initialConfig,topic:g.key}
  for(const [id,glosses] of g.items){
   const item=index.get(id)
   if(!item||!forTopic(item,scope,'')){errors.push(g.key+' '+id);continue}
   if(item.senses?.length){
    const matches=new Set(matchingSenses(item,scope,'').map(s=>s.ko))
    if(!glosses.size||[...glosses].some(t=>!matches.has(t)))errors.push(g.key+' '+id+' meanings')
   }else if(glosses.size&&(!glosses.has(item.ko)||glosses.size>1))errors.push(g.key+' '+id+' gloss')
  }
  for(const slot of g.slots){
   const items=slots.get(slot)
   if(!items?.length||items.some(i=>i.topic!==g.parent||!forTopic(i,scope,'')))errors.push(g.key+' '+slot)
  }
  const words=filterItems(baseItems,scope)
  if(words.length<10)errors.push(g.key+' '+words.length+' words')
  if(!g.slots.size&&![...g.items.keys()].some(k=>k.startsWith('lesson:')))errors.push(g.key+' missing sentences')
 }
 expect(errors).toEqual([])
})
it('L04 narrows the existing topic, vocabulary grade and free text to reviewed senses',()=>{
 const pool=filterItems(baseItems,soccer)
 expect(pool.find(i=>i.en==='goalkeeper')?.ko).toBe('골키퍼')
 expect(pool.find(i=>i.en==='goal')?.ko).toBe('골')
 expect(pool.find(i=>i.en==='fan')?.ko).toBe('팬')
 expect(pool.find(i=>i.en==='shot')?.ko).toBe('슛')
 const parent=filterItems(baseItems,{...soccer,topic:'취미'})
 const ids=new Set(parent.map(i=>i.id))
 expect(pool.every(i=>ids.has(i.id))).toBe(true)
 expect(filterItems(baseItems,{...soccer,query:'  GoALKeEPer  '}).some(i=>i.en==='goalkeeper')).toBe(true)
 expect(filterItems(baseItems,{...soccer,grade:0,query:'goalkeeper'})).toEqual([])
 const score=index.get('base-score')!
 const readings=(topic:string)=>matchingSenses(score,{grade:null,topic},'').map(s=>s.ko)
 expect(readings('취미/음악과 연주')).toEqual(['악보'])
 expect(readings(soccer.topic)).toEqual(['점수','득점하다'])
 const order=index.get('base-order')!
 expect(matchingSenses(order,{grade:null,topic:'음식'},'').map(s=>s.ko).sort()).toEqual(['주문','주문하다'])
 expect(filterItems([{...order,id:'user-sample'}],{...soccer,topic:'음식/식사와 주문'})).toEqual([])
 const limited={...soccer,query:'골키퍼'}
 const proposed=suggestChanges(baseItems,limited,filterItems(baseItems,limited).length)
 for(const s of proposed){
  expect(Object.keys(s.change)).toHaveLength(1)
  expect(Math.min(limited.size,filterItems(baseItems,{...limited,...s.change}).length)).toBe(s.count)
 }
 const small={...soccer,size:200}
 expect(suggestChanges(baseItems,small,pool.length)).toContainEqual({label:'취미 전체',change:{topic:'취미'},count:200})
})
it('L04, L05, R01 keeps the selected sense for endless practice after changing preferences and restoring',()=>{
 const config:Config={...soccer,types:['meaning'],size:0,query:'슛'}
 const pool=filterItems(baseItems,config)
 const item=pool.find(i=>i.en==='shot')!
 const s=begin('축구',[question(item,'meaning',baseItems)],'endless',[],config.types,2)
 s.criteria=config
 let p=setSession(initialProfile(),s)
 p.meta[item.id]={...emptyMeta(),saved:true,sense:'주사'}
 p.prefs.config={...initialConfig,topic:'건강'}
 for(let n=0;n<12;n++){
  const session=p.sessions[s.id],q=session.queue[session.cursor]
  const current=askedItem(index.get(q.item)!,q)
  expect(pool.some(i=>i.id===current.id&&i.ko===current.ko)).toBe(true)
  if(current.en==='shot')expect(current.ko).toBe('슛')
  p=submit(edit(p,s.id,{draft:current.ko}),s.id,q.id,current)
  p=profileSchema.parse(next(p,s.id,p.sessions[s.id].submitted!,baseItems))
 }
 expect(p.sessions[s.id].criteria).toEqual(config)
 expect(p.meta[item.id].sense).toBe('주사')
 const result=plan({pool,types:config.types,size:10,ratio:100,grade:2,meta:p.meta,progress:buildProgress(p.attempts),scope:config})
 expect(result.rows.find(r=>r.item.id===item.id)?.item.ko).toBe('슛')
})
it('L04, C01 keeps grocery and kitchen words and sentences available at every length',()=>{
 const meal=(topic:string,level:number,types:Config['types'])=>filterItems(baseItems,{...initialConfig,topic:'음식/'+topic,level,types})
 for(const topic of ['식재료와 장보기','조리와 주방','식사와 주문','카페와 음료']){
  expect(meal(topic,1,['meaning']).length,topic).toBeGreaterThanOrEqual(10)
  for(let level=2;level<=8;level++)expect(meal(topic,level,[level===2?'meaning':'write']).length,topic+' '+level).toBeGreaterThanOrEqual(2)
 }
 const senses=(term:string,topic:string)=>matchingSenses(index.get('base-'+term)!,{grade:null,topic},'').map(s=>s.ko)
 expect(senses('pass','음식/식사와 주문')).toEqual(['건네다'])
 expect(senses('pass','취미/축구')).not.toContain('건네다')
 expect(senses('table','학교/수학과 수치')).toEqual(['표'])
 expect(senses('table','음식/식사와 주문')).toEqual(['탁자'])
 expect(senses('chill','음식/조리와 주방')).toEqual(['차갑게 식히다'])
 expect(senses('chill','건강/증상과 진료')).toEqual(['오한'])
})
