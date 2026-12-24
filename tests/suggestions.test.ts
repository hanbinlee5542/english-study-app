import {expect,it} from 'vitest'
import {initialConfig,type Item,type Config} from '../src/domain/model'
import {exampleForSet} from '../src/domain/selection'
import {filterItems,typesForLevel} from '../src/domain/plan'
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
it('L03, L04 keeps custom types through level changes and follows recommended defaults automatically',()=>{
 const auto=typesForLevel(initialConfig,8)
 expect(auto.types).toEqual(['choice','blank','order','write'])
 expect(typesForLevel({...initialConfig,...auto},1).types).toEqual(initialConfig.types)
 expect(typesForLevel({...initialConfig,types:['spelling']},8)).toEqual({types:['spelling'],manualTypes:true,level:8})
 expect(typesForLevel({...initialConfig,manualTypes:true},2).types).toEqual(initialConfig.types)
})
it('L03 preview stays within the pool, outside the queued answers and away from personal data',()=>{
 const [target,variant,personal,near,far]=items(5)
 target.alt=['I pack my luggage.']
 variant.en='I pack my luggage.'
 personal.id='user-private'
 near.en='I check my bag.'
 far.en='I inspect my luggage.'
 far.grade=5
 expect(exampleForSet([target],[{item:target}],2)).toBeUndefined()
 expect(exampleForSet([target,variant,personal],[{item:target}],2)).toBeUndefined()
 expect(exampleForSet([target,variant,personal,near,far],[{item:target}],5)).toBe(far)
 expect(exampleForSet([target,variant,personal,near,far],[{item:target}],2)).toBe(near)
})
it('L04 can broaden only the match while keeping the query, grade and topic',()=>{
 const config={...c,queryExact:true}
 const pool=items(3)
 expect(filterItems(pool,config)).toHaveLength(0)
 const [suggestion]=suggestChanges(pool,config,0)
 expect(suggestion).toEqual({label:'예문까지 검색',change:{queryExact:false},count:3})
 expect(filterItems(pool,{...config,...suggestion.change})).toEqual(pool)
 expect(config.query).toBe('bag')
})
