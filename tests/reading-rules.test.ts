import {expect,it} from 'vitest'
import {readAssignments,readContexts} from '../src/content/readingRules'

it('F04, C02 reports invalid contexts at the source before a content release',()=>{
 for(const invalid of [
  'of the ship','@','@ here @','@/there now','@ foo//bar','@ a/a','@ I',
  'the ^ @','@ $ now','@ :other','@ foo;','@ one|extra'
 ]){
  const source='# word | meaning | context\r\n\r\ngate|문|'+invalid
  expect(()=>readContexts(source,true),invalid).toThrow(/reading-cues\.txt:3 /)
 }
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
