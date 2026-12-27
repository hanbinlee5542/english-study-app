import {expect,it} from 'vitest'
import {dateKey,initialProfile,type Item,type Attempt,emptyMeta} from '../src/domain/model'
import {buildProgress} from '../src/domain/progress'
import {monthDates,monthSelection,periodBounds,statsFor} from '../src/domain/report'

const bank:Item={id:'bank',en:'bank',ko:'은행',topic:'직장',level:1,grade:1,senses:['은행','강둑'].map(ko=>({ko,topic:'일상',topics:['일상'],meanings:[],pos:'명사',ipa:'bæŋk',grade:1}))}
const items=new Map([[bank.id,bank]])
const at=(day:number,hour=12)=>+new Date(2025,0,day,hour)
const now=at(3)
function attempt(id:string,day:number,extra:Partial<Attempt>={}):Attempt{
 return {id,qid:id,session:id,item:'bank',type:'meaning',time:at(day),updated:at(day),retry:0,
  result:'wrong',sense:'강둑',answer:'?',hint:false,duration:10,assessment:false,rating:1,...extra}
}
const correct={result:'correct',rating:3} as const

it('T02 uses local weeks and dates through a year boundary, leap day and empty months',()=>{
 expect(dateKey(periodBounds(now,1))).toBe('2024-12-30')
 expect(dateKey(periodBounds(now,1,-1))).toBe('2024-12-23')
 expect(dateKey(periodBounds(now,2,-1))).toBe('2024-12-01')
 expect(dateKey(periodBounds(now,3,-1))).toBe('2024-01-01')
 const days=new Set(['2024-02-29','2024-12-03','2024-12-17','2025-01-01'])
 const leap=new Date(2024,1,1)
 expect(monthDates(leap).filter(Boolean)).toHaveLength(29)
 expect(monthSelection(leap,new Date(now),days)).toBe('2024-02-29')
 expect(monthSelection(new Date(2024,11,1),new Date(now),days)).toBe('2024-12-17')
 expect(monthSelection(new Date(2024,10,1),new Date(now),days)).toBe('2024-11-01')
 expect(monthSelection(new Date(2025,0,1),new Date(now),days)).toBe('2025-01-03')
})

it('T03 compares the requested period, preserving first results and separate counters for other activities',()=>{
 const p=initialProfile()
 p.attempts={last:attempt('last',-7,correct),first:attempt('first',-1,correct),
  wrong:attempt('wrong',1),duplicate:attempt('duplicate',1,{...correct,qid:'wrong',time:at(1,15)}),
  retry:attempt('retry',2,{...correct,retry:1,session:'wrong'}),
  manual:attempt('manual',2,{result:'self',selfOK:true,rating:3}),
  hinted:attempt('hinted',3,{...correct,hint:true,rating:2}),
  assessment:attempt('assessment',3,{assessment:true})}
 p.seconds={'2024-12-24-browser':60,'2024-12-30-phone':5,'2025-01-01-phone':30,'2025-01-01-browser':15,'2025-01-04-phone':20}
 p.meta.bank={...emptyMeta(),sense:'강둑',manual:4}
 const progress=buildProgress(p.attempts)
 const week=statsFor(p,progress,items,now,1)
 expect(week).toMatchObject({seconds:50,prevSeconds:60,mastered:1,mastery:100,summary:{primary:4,correct:1,eligible:3,rate:33,manual:1,hinted:1,retry:1,fixed:1}})
 expect([week.days.size,week.lastDays.size]).toEqual([4,1])
 expect(week.skillStats[0]).toMatchObject({delta:-67,eligible:3,rate:33})
 expect(week.skillStats[1]).toMatchObject({delta:null,eligible:0,rate:null})
 expect(week.byDay['2025-01-01']).toBe(45)
 expect(statsFor(p,progress,items,now,2)).toMatchObject({prevSeconds:65,seconds:45,summary:{rate:0},prev:{rate:100}})
 expect(statsFor(p,progress,items,now,4)).toMatchObject({seconds:110,prevSeconds:0,summary:{rate:50},prev:{rate:null}})
})

it('T03 counts open errors by sense and skill inside the requested range, skipping unavailable entries',()=>{
 const p=initialProfile()
 p.attempts={old:attempt('old',-8),a:attempt('a',-1),b:attempt('b',2),c:attempt('c',3,{sense:'은행'}),
  unavailable:attempt('unavailable',2,{item:'unavailable'}),spell:attempt('spell',1,{type:'spelling'})}
 const progress=buildProgress(p.attempts)
 const week=statsFor(p,progress,items,now,1)
 expect(week.weak.map(w=>[w.item.ko,w.skill,w.count,w.selected.id])).toEqual([['강둑',0,2,'b'],['은행',0,1,'c'],['강둑',1,1,'spell']])
 expect(statsFor(p,progress,items,now,0).weak.map(w=>w.selected.id)).toEqual(['c'])
 expect(statsFor(p,progress,items,now,4).weak[0].count).toBe(3)
 expect(progress.wrong.find(t=>t.skill===0&&t.item==='bank')?.errors.length).toBe(4)
 p.attempts.pass1=attempt('pass1',4,correct)
 p.attempts.pass2=attempt('pass2',5,correct)
 const solved=statsFor(p,buildProgress(p.attempts),items,at(5),4)
 expect(solved.weak.map(t=>t.selected.id)).toEqual(['spell'])
})
