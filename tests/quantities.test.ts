import {expect,it} from 'vitest'
import {alignment,check,contrastWords,matchedAlternative,semanticDifference} from '../src/domain/grade'
import {standardizedNumbers,measureModifier,amountLabel} from '../src/domain/quantities'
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
  ['five minutes','5 minutes'],['not one','not 1'],['a million','1000000'],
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

it('F01, P07 matches large amounts only when all scales descend and preserves the typed words',()=>{
 for(const [spoken,digits] of [
  ['one million','1,000,000'],['a million and one','1,000,001'],
  ['two hundred fifty million','250,000,000'],['two million five hundred thousand','2,500,000'],
  ['2 million 500 thousand','2,500,000'],['seven billion four thousand and six','7,000,004,006'],
  ['one trillion one billion one million one thousand one','1001001001001'],
  ['minus three million point zero three','-3000000.03'],
  ['nine hundred ninety-nine trillion nine hundred ninety-nine billion nine hundred ninety-nine million nine hundred ninety-nine thousand nine hundred ninety-nine','999,999,999,999,999']
 ]){
  expect(standardizedNumbers(spoken),spoken).toBe(digits.replaceAll(',',''))
  const target={...item,en:'We counted '+spoken+'.'}
  expect(check(target,dictation,'We counted '+digits+'.')).toBe('correct')
  expect(check(target,dictation,'We counted '+digits+'.',true)).toBe('wrong')
 }
 const typed='We counted two million three hundred thousand votes.'
 const diff=alignment(typed,'We counted 2,400,000 votes.')
 expect(diff.filter(d=>d.type!=='same')).toEqual([{from:'two million three hundred thousand',to:'2,400,000',type:'typo'}])
 expect(contrastWords(typed,diff,'from')?.filter(part=>part.highlight).map(part=>part.word)).toEqual(['two','million','three','hundred','thousand'])
 for(const [input,expected] of [
  ['a million and a billion','1000000 and 1000000000'],
  ['one billion and three billion','1000000000 and 3000000000'],
  ['one thousand and two million','1000 and 2000000'],
  ['three hundred thousand and five hundred thousand','300000 and 500000'],
  ['one two three','1 2 3'],['0001 thousand','0001 thousand'],['1000 million','1000 million'],
  ['1,500,00','1,500,00'],['3.500 million','3.500 million'],['tens of millions','tens of millions'],
  ['one point five million','1.5 million'],['a millionth','a millionth'],['007','007']
 ])expect(standardizedNumbers(input),input).toBe(expected)
 expect(semanticDifference('I counted 3 million.','I counted 30 million.')).toBe('number')
 expect(check({...item,en:'I counted three million.'},writing,'I counted three billion.')).toBe('wrong')
 expect(check({...item,en:'It cost one million.'},dictation,'It cost 1,000,000.00.')).toBe('wrong')
})

it('F01, P07 compares ordinals in dates and ordered nouns without treating a duration as a date',()=>{
 for(const [spoken,digits] of [
  ['June first','June 1'],['June first','June 1st'],['July twelfth','July 12th'],
  ['February twenty-ninth','February 29'],['the twenty-first of May','the 21st of May'],
  ['January thirty first','January 31st'],['my twenty first birthday','my 21st birthday'],
  ['in seventh grade','in 7th grade'],['the ninth question','the 9th question'],
  ['the second floor','the 2nd floor'],['our hundredth visit','our 100th visit']
 ]){
  const target={...item,en:'They said '+spoken+'.'}
  expect(check(target,dictation,'They said '+digits+'.'),spoken).toBe('correct')
  expect(check(target,dictation,'They said '+digits+'.',true),spoken).toBe('wrong')
 }
 for(const [spoken,digits] of [
  ['Wait a second.','Wait a 2nd.'],['A twenty-second timer.','A 22nd timer.'],
  ['July eleventh.','July 11st.'],['June first.','June 1th.'],['June second.','June 2.0.'],
  ['The seventh floor.','The 7 floor.'],['February thirtieth.','February 30.'],
  ['September thirty-first.','September 31.'],['First.','1st.']
 ])expect(check({...item,en:spoken},dictation,digits),spoken).toBe('wrong')
 expect(semanticDifference('We arrive on March second.','We arrive on March 3.')).toBe('number')
 expect(semanticDifference('On the 23rd floor.','On the twenty-second floor.')).toBe('number')
 expect(semanticDifference('Our second visit.','Our two visits.')).toBeUndefined()
})

it('F04 formats whole amounts for feedback without dropping digits or reinterpreting codes',()=>{
 expect(amountLabel('two million three hundred thousand')).toBe('2,300,000')
 expect(amountLabel('1,000,005.020')).toBe('1,000,005.020')
 expect(amountLabel('minus one hundred')).toBe('-100')
 expect(amountLabel('007')).toBeUndefined()
 expect(amountLabel('twenty three minutes')).toBeUndefined()
})
