import {expect,it} from 'vitest'
import {initialConfig,type Item,type Config} from '../src/domain/model'
import {filterItems} from '../src/domain/plan'
import {suggestChanges} from '../src/domain/suggestions'

function items(count:number, fields:Partial<Item>={}):Item[] {
 return Array.from({length:count},(_,i)=>({
  id:'item-'+fields.grade+'-'+i,level:3,grade:2,topic:'여행',en:'I pack my bag.',ko:'가방을 싸요.',...fields
 }))
}
const c:Config={...initialConfig,level:3,grade:2,query:'bag',topic:'여행',types:['write']}

it('L04 a suggestion changes only a single condition and predicts the true set size',()=>{
 const bank=[...items(2),...items(3,{grade:1}),...items(12,{grade:3}),...items(12,{grade:6}),...items(4,{topic:'일상'})]
 const snapshot=structuredClone(c)
 const suggestions=suggestChanges(bank,c,2)
 expect(suggestions).toEqual([
  {label:'어휘 B1',change:{grade:3},count:10},
  {label:'모든 주제',change:{topic:''},count:6}
 ])
 expect(c).toEqual(snapshot)
 for(const suggestion of suggestions){
  const next={...c,...suggestion.change}
  expect(Object.keys(suggestion.change)).toHaveLength(1)
  expect(Math.min(c.size,filterItems(bank,next).length)).toBe(suggestion.count)
 }
 expect(suggestChanges(bank,{...c,size:0},2)).toEqual([])
 expect(suggestChanges(bank,{...c,size:2},2)).toEqual([])
})

it('L04 preserves a requested picture task and avoids unrelated level changes',()=>{
 const bank=[...items(5,{grade:1}),...items(8,{level:1}),...items(6,{level:4,picture:'bag'})]
 expect(suggestChanges(bank,{...c,types:['describe','write']},0)).toEqual([
  {label:'Lv. 4 기초 문장',change:{level:4},count:6}
 ])
 expect(suggestChanges(bank,{...c,topic:'건강',query:'miss'},0)).toEqual([])
 expect(suggestChanges(bank,{...c,query:'unknown'},0)).toEqual([])
 expect(suggestChanges(items(4),{...c,query:'unknown'},0)).toEqual([
  {label:'검색어 지우기',change:{query:''},count:4}
 ])
})
