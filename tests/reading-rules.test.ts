import {expect,it} from 'vitest'
import {readSeparable,includesExpression} from '../src/content/separableRules'
import {readAssignments,readContexts,readPhraseNotes} from '../src/content/readingRules'

it('F04, C02 keeps a local explanation on the marked occurrence, including quoted words',()=>{
 const index=readPhraseNotes('I can open the [can].|통조림 통\nThe word “[walk]” has two meanings.|걷다 · 산책')
 expect(index.get('I can open the can.')).toEqual([{short:'can',long:'통조림 통',start:4,end:5}])
 expect(index.get('The word “walk” has two meanings.')?.[0].start).toBe(2)
 expect(index.has('I can open the gate.')).toBe(false)
 for(const row of ['I [ran in]to Lee.|우연히 만났다','I [ran] [into] Lee.|만났다','I [] into Lee.|달렸다',
  'I [ran into] Lee.|만났다\nI ran [into] Lee.|안으로']){
  expect(()=>readPhraseNotes(row)).toThrow(/phrase-notes\.txt/)
 }
})

it('F04, C02 reports invalid contexts at the source before a content release',()=>{
 for(const invalid of [
  'of the ship','@','@ here @','@/there now','@ foo//bar','@ a/a','@ I',
  'the ^ @','@ $ now','@ :other','@ foo;','@ one|extra','@= finish','@=get @ it','@=GET up','i @=get/got it'
 ]){
  const source='# word | meaning | context\r\n\r\ngate|문|'+invalid
  expect(()=>readContexts(source,true),invalid).toThrow(/reading-cues\.txt:3 /)
 }
 const exact=readContexts('get|이해하다|^ i @=get it $',true)
 expect(exact.rules.get('get')?.[0]).toMatchObject({form:'get',before:[['^'],['i']],after:[['it'],['$']]})
 const repeated='gate|문|@ to/in\ngate|탑승구|@ in/to'
 expect(()=>readContexts(repeated,true)).toThrow(/reading-cues\.txt:2 .*reading-cues\.txt:1/)
})

it('F04, C02 matches longer contexts first, preserving priority and valid boundary alternatives',()=>{
 const source='gate|문|@ $;the @ $\ngate|탑승구|^ your @;at the @ today/$'
 const {rules}=readContexts(source,true)
 expect(readContexts(source).rules).toEqual(rules)
 expect(rules.get('gate')?.map(rule=>[rule.gloss,rule.before.length,rule.after.length])).toEqual([
  ['탑승구',2,1],['문',1,1],['탑승구',2,0],['문',0,1]
 ])
})

it('F04, C02 rejects duplicate word assignments, extra columns and missing fields',()=>{
 const source='keep|kept|유지하다|one two'
 const file='slot-cues.txt'
 expect(readAssignments(source,file).get('two')?.get('kept')).toEqual({lemma:'keep',gloss:'유지하다'})
 for(const row of ['keep|kept|유지하다','keep|kept||three','keep|kept|기록하다|two','keep|kept|쓰다|four|five']){
  expect(()=>readAssignments(source+'\n'+row,file),row).toThrow(/slot-cues\.txt:2 /)
 }
})

it('C02, F04 checks split verb forms and word boundaries when building phrase examples',()=>{
 const rules=readSeparable('show around||us;guest;new students\nput on|입다|coat')
 const show=(sentence:string)=>includesExpression('show around',['show around','showed around'],sentence,rules)
 expect(show('She showed us around.')).toBe(true)
 expect(show('Please show the new students around.')).toBe(true)
 expect(show('She showed us her pictures around noon.')).toBe(false)
 expect(show('Please show everyone around.')).toBe(false)
 expect(includesExpression('put on',['put on'],'Put your coat on.',rules,'입다')).toBe(true)
 expect(includesExpression('put on',['put on'],'Put your coat on the bed.',rules,'입다')).toBe(false)
 expect(includesExpression('put on',['put on'],'Put your coat on.',rules,'공연하다')).toBe(false)
 expect(includesExpression('on board',['on board'],'Please get on board.',rules)).toBe(true)
 expect(includesExpression('on board',['on board'],'A note on boarding.',rules)).toBe(false)
 expect(()=>readSeparable('show around||us;us')).toThrow()
 expect(()=>readSeparable('show around||us|extra')).toThrow()
})
