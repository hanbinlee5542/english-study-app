import {expect,it} from 'vitest'
import {isolatedReading} from '../scripts/isolated-reading'
import {renderKey} from '../scripts/voice-text'

it('keeps the initial vowel in eats without changing other words or readings',()=>{
 expect(isolatedReading('en:eats','us2:ˈits.')).toBe('ipa3-after-us:ˈits')
 expect(isolatedReading('en:eats','us2:ˈɛts.')).toBe('ipa3:ˈɛts')
 expect(isolatedReading('en:eats out','us2:ˈits ˈaʊt.')).toBe('us2:ˈits ˈaʊt.')
})

it('V01 gives each comparison word the approved K3 word voice',()=>{
 for(const [word,ipa] of [['bike','baɪk'],['bite','baɪt'],['back','bæk'],['bat','bæt'],['pick','pɪk'],['pit','pɪt']]){
  expect(isolatedReading('en:'+word,renderKey('ipa:'+ipa))).toBe('ipa3:'+ipa)
 }
})

it('V01 keeps the selected speaker across previous retakes, capitalization and example tokens',()=>{
 for(const key of ['en:approve','en:Approve']){
  for(const source of ['ipa:əˈpɹuv','us2:əˈpɹuv.'])expect(isolatedReading(key,source)).toBe('ipa3:əˈpɹuv')
 }
 expect(isolatedReading('en:thigh','ipa:θaɪ')).toBe('ipa3:θaɪ')
 expect(isolatedReading('en:thigh','us2:ˈθaɪ.')).toBe('ipa3:ˈθaɪ')
 expect(isolatedReading('en:steak','ipa:steɪk')).toBe('ipa3:steɪk')
 expect(isolatedReading("en:I'm",'us2:ˈaɪm.')).toBe('ipa3:ˈaɪm')
 expect(isolatedReading('en:four-leaf',renderKey('us2:ˈfɔɹ ˈlif.'))).toBe('ipa3:ˈfɔɹˌlif')
 expect(isolatedReading('en:double-checking','us2:ˈdʌbəl ˈtʃɛkɪŋ.')).toBe('ipa3:ˈdʌbəl ˈtʃɛkɪŋ')
 expect(isolatedReading('en:judge',renderKey('ipa:dʒʌdʒ'))).toBe('ipa3:dʒʌdʒ')
 expect(isolatedReading('en:lawyer',renderKey('ipa:ˈlɔjɚ'))).toBe('ipa3:ˈlɔɪɚ')
})

it('V01 preserves meaning-specific readings, stress and the Ready cue',()=>{
 for(const [key,ipa] of [['live','lɪv'],['live','laɪv'],['read','ɹid'],['read','ɹɛd'],
  ['record','ˈɹɛkɚd'],['record','ɹɪˈkɔɹd'],['bow','boʊ'],['bow','baʊ']]){
  expect(isolatedReading('en:'+key+'|'+ipa,renderKey('ipa:'+ipa))).toBe('ipa3:'+ipa)
 }
 expect(isolatedReading('en:ready','ipa:ˈɹɛdi')).toBe('ipa3:ˈɹɛdi')
})

it('V01 keeps K3 retakes confined to the reviewed word pronunciation',()=>{
 for(const [word,ipa,recipe] of [
  ['face','feɪs','ipa3-f:feɪs'],['glove','ɡlʌv','ipa3-first:ɡlʌv'],
  ['eat','it','ipa3-second:it'],['he','hi','ipa3-after-word:hi'],
  ['rude','ɹud','ipa3-after-us:ɹud'],['ever','ˈɛvɚ','ipa3-light:ˈɛvɚ'],
  ['we','wi','ipa3-phones:wˈiː.'],
 ]){
  expect(isolatedReading('en:'+word,'ipa:'+ipa)).toBe(recipe)
  expect(isolatedReading('en:'+word.toUpperCase(),'us2:'+ipa+'.')).toBe(recipe)
  expect(isolatedReading('en:'+word+' now','us2:'+ipa+'.')).toBe('us2:'+ipa+'.')
 }
 expect(isolatedReading('en:face','ipa:feɪst')).toBe('ipa3:feɪst')
 expect(isolatedReading('en:fair','ipa:fɛɹ')).toBe('ipa3:fɛɹ')
 expect(isolatedReading('en:vase','ipa:veɪs')).toBe('ipa3:veɪs')
})

it('V01 leaves phrases, punctuation, Korean clips and unknown inputs untouched',()=>{
 for(const [key,src] of [
  ['en:approve it','us2:əˈpɹuv ɪt.'],['en:Approve it','us2:əˈpɹuv.'],
  ['en:back and forth','us3:ˈbæk æn ˈfɔɹθ.'],['en:Stop!','us2:stɑp!'],
  ['en:Ready.','us2:ˈɹɛdi.'],['en:24-hour','us2:ˈtwɛnti fɔɹ aʊɚ.'],
  ['ko:approve','ipa:əˈpɹuv'],['ko:승인하다','ko-short:승인하다'],['en:safe','device:safe']
 ])expect(isolatedReading(key,src)).toBe(src)
 expect(()=>isolatedReading('en:missing','us2:.')).toThrow('발음 기호')
})
