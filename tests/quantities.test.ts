import {expect,it} from 'vitest'
import {alignment,check,contrastWords,matchedAlternative,semanticDifference} from '../src/domain/grade'
import {standardizedNumbers,measureModifier} from '../src/domain/quantities'
import type {Item} from '../src/domain/model'
import {question} from '../src/domain/plan'

const item:Item={id:'sample',en:'I need one hundred labels.',ko:'라벨이 백 장 필요해요.',level:3,grade:2,topic:'일상'}
const writing=question(item,'write',[item])
const dictation=question(item,'dictate',[item])

it('F01, P07 matches cardinal expressions without rounding or ignoring the sign',()=>{
 for(const [spoken,digits] of [
  ['one hundred','100'],['a hundred and twenty-six','126'],['one hundred twenty six','126'],
  ['five thousand six hundred and forty','5,640'],['a thousand and one','1,001'],
  ['one hundred and three thousand two hundred nine','103209'],
  ['minus five','-5'],['negative two point zero five','-2.05'],
  ['the fifth-floor unit','the 5th-floor unit'],['a twenty-first-floor apartment','a 21st-floor apartment'],
  ['a two-bedroom house','a 2-bedroom house'],['a twenty-five-minute walk','a 25-minute walk'],
  ['a two-hour trip','a 2-hour trip'],['a twenty-five-year-old','a 25-year-old'],
  ['a six-digit code','a 6-digit code'],['in her thirties','in her 30s'],
  ['in their early twenties','in their early 20s'],['in his mid-fifties','in his mid-50s'],
  ['in the late nineties',"in the late '90s"],['highs in the eighties','highs in the 80s'],
  ['zero point one zero','0.10'],['twenty-two','22'],["three o'clock",'3:00'],
  ['three thirty p.m.','3:30 PM'],['ten am','10:00 a.m.'],["eleven o'clock at night",'11:00 at night']
 ]){
  const target={...item,en:'We said '+spoken+'.'}
  expect(check(target,dictation,'We said '+digits+'.'),spoken).toBe('correct')
  expect(check(target,dictation,'We said '+digits+'.',true),spoken).toBe('wrong')
 }
 for(const [source,expected] of [
  ['a deal','a deal'],['one and two','1 and 2'],['one one zero','1 1 0'],
  ['three thousand and five thousand','3000 and 5000'],['minus','minus'],
  ['negative results','negative results'],['one hundred and one hundred','100 and 100'],
  ['a 20s timer','a 20s timer'],['a twenties timer','a twenties timer'],['the 1990s','the 1990s'],
  ['her 35s','her 35s'],['her thirties','her 30s'],['the 1930s','the 1930s'],
  ['five minutes','5 minutes'],['not one','not 1'],['a million','a million'],
  ['003','003'],['the twenty-second','the twenty-second'],['1,2','1,2']
 ])expect(standardizedNumbers(source),source).toBe(expected)
 expect(check(item,dictation,'I need 1 labels.')).toBe('wrong')
 expect(check(item,writing,'I need 100 labels.')).toBe('correct')
})

it('F01, F02 avoids definitive feedback based on unlike quantities or reordered clauses',()=>{
 for(const [left,right] of [
  ['It takes one hour.','It takes sixty minutes.'],
  ['I paid 500 cents.','I paid five dollars.'],
  ['At 3:00 pm.','At 15:00.'],['At 9:00.','At nine.'],
  ['This costs $1.00.','This costs $1.'],
  ['We have two cats and three dogs.','We have three dogs and two cats.']
 ]){
  expect(semanticDifference(left,right),left).toBeUndefined()
  expect(check({...item,en:left},writing,right)).toBe('self')
 }
 for(const [left,right] of [
  ['It takes two hours.','It takes three hours.'],['At 3:00 pm.','At 3:00 am.'],
  ['At 3:15.','At 3:50.'],['It is minus five degrees.','It is five degrees.'],
  ['The fifth-floor apartment.','The 6th-floor apartment.'],
  ['A ten-minute walk.','A 15-minute walk.'],
  ['She is in her twenties.','She is in her 30s.'],
  ['We met in the 1980s.','We met in the 1990s.'],
  ['I need a six-digit code.','I need a 4-digit code.'],
  ['The code is 023.','The code is 23.'],['She paid $1,500.','She paid $1.50.']
 ]){
  expect(semanticDifference(left,right),left).toBe('number')
  expect(check({...item,en:left},writing,right)).toBe('wrong')
 }
})
it('P07 keeps a multiword quantity intact in partial dictation feedback',()=>{
 const source="I've packed one hundred and fifty cards."
 const target='I have packed 150 books.'
 const diff=alignment(source,target)
 expect(diff.filter(d=>d.type!=='same')).toEqual([{type:'typo',from:'cards',to:'books'}])
 expect(contrastWords(source,diff,'from')?.filter(p=>p.highlight)).toEqual([{word:'cards.',highlight:true}])
 const error=alignment('She has thirty two bags.','She has 23 bags.')
 expect(contrastWords('She has thirty two bags.',error,'from')?.filter(p=>p.highlight).map(p=>p.word)).toEqual(['thirty','two'])
})
it('F01, F04 interprets common measurement compounds while leaving unsupported or ambiguous hyphens alone',()=>{
 for(const [input,key,label] of [
  ['two-bedroom','2-bedroom','침실이 2개인'],['3-room','3-room','방이 3개인'],
  ['Fifth-floor','5th-floor','5층에 있는'],['twelfth-floor','12th-floor','12층에 있는'],
  ['twenty-first-floor','21st-floor','21층에 있는'],['113th-floor','113th-floor','113층에 있는'],
  ['thirty-five-minute','35-minute','35분'],['20-hour','20-hour','20시간'],['twelve-foot','12-foot','12피트'],
  ['seven-year-old','7-year-old','7살의 · 7년 된'],['six-digit','6-digit','6자리']
 ])expect(measureModifier(input),input).toMatchObject({key,label})
 for(const value of ['two-bedrooms','twenty-second','two-floor','first-day','20th-hour','13rd-floor','11st-floor','1rd-floor','005-day','-5-year','3-day-long','three-thing','home-made','second-hand']){
  expect(measureModifier(value),value).toBeUndefined()
  expect(standardizedNumbers(value),value).toBe(value)
 }
})

it('F04 identifies the registered alternative of a correct sentence independently of current grading settings',()=>{
 const home={...item,en:"It's a ten-minute walk.",alt:['It takes ten minutes to walk there.',"It's a ten-minute walk away."]}
 expect(matchedAlternative(home,writing,'It is a 10-minute walk.')).toBe(-1)
 expect(matchedAlternative(home,writing,'It takes 10 minutes to walk there.')).toBe(0)
 expect(matchedAlternative(home,dictation,'It is a 10-minute walk away.')).toBe(1)
 expect(matchedAlternative(home,writing,'It takes 20 minutes to walk there.')).toBe(-1)
 expect(matchedAlternative(home,{...writing,type:'blank'},home.alt[1])).toBe(-1)
 expect(matchedAlternative({...home,level:1},writing,home.alt[1])).toBe(-1)
})
