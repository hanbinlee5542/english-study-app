import test from 'node:test'
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {combine} from '../scripts/batch/phrases.mjs'
import assert from 'node:assert/strict'
import {connectedReading,shortTakes,takes} from '../scripts/connected-reading.mjs'
import {alternatives,connectedAlternatives,matchedReading,adjust,readingStamp} from '../scripts/clarity.mjs'
import {focus} from '../scripts/selected-readings.mjs'

test('keep the second syllable in -awing, not the vowel in coin',()=>{
 const key='en:My drawings of a puppy gnawing a coin.'
 const value='maɪ ˈdɹɔɪŋz əv ə ˈpʌpi ˈnɔɪŋ ə ˈkɔɪn.'
 assert.equal(connectedReading(key,'us2:'+value),'us4:maɪ ˈdɹɔˌɪŋz əv ə ˈpʌpi ˈnɔwɪŋ ə ˈkɔɪn.')
 assert.equal(connectedReading('en:had unpacked','us3:hæd ənˈpækt.'),'us4:hæd ˌʌn ˈpækt.')
 assert.equal(connectedReading('en:We unpacked.','us2:wi ənˈpækt.'),'us4:wi ˌʌnˈpækt.')
 assert.equal(connectedReading('en:enjoying a toy','us2:ɛndʒˈɔɪɪŋ ə ˈtɔɪ.'),'us4:ɛndʒˈɔɪɪŋ ə ˈtɔɪ.')
})
test('weak forms get exact conditional overrides, not broad pronunciation changes',()=>{
 const key="en:I'm on my way.",source='us4:ˈaɪm ɑn maɪ ˈweɪ.'
 const output=adjust(source,'on=1')
 assert.equal(output,'us4:ˈaɪm ˈɑn maɪ ˈweɪ.')
 const pending={id:key,recipe:source,diff:[[['on','in']],[['on','in']]]}
 assert.deepEqual(alternatives(pending),['on=1','on=2','on=3'])
 assert.deepEqual(alternatives({...pending,id:'en:on and on'}),[])
 assert.deepEqual(alternatives({...pending,recipe:'ipa3:ɑn'}),[])
 const rules=new Map([[key,['on=1',readingStamp(key,source,output)]]])
 assert.equal(matchedReading(rules,key,source),output)
 assert.equal(matchedReading(rules,key,source+'!'),source+'!')
 assert.equal(matchedReading(rules,key+'?',source),source)
 assert.equal(matchedReading(rules,key,'ipa3:ɑn'),'ipa3:ɑn')
 assert.equal(adjust('us4:ɑn ɑn.','on=1'),null)
 assert.equal(adjust('us4:ɑnə.','on=1'),null)
 assert.throws(()=>adjust(source,'on=0'))
 assert.throws(()=>adjust(source,'missing=1'))
 assert.ok(focus.size>0)
 assert.equal(connectedReading(key,source.replace('us4','us2')),output)
 for(const [text,[,pin]] of focus){
  assert.match(text,/^en:.+\s.+/)
  assert.match(pin,/^[a-f0-9]{32}$/)
 }
})
test('a join needs one matching phrase in text and speech, plus its own decoder evidence',()=>{
 const sample={id:'en:I want to leave.',recipe:'us4:ˈaɪ ˈwɑnt tə ˈliv.',diff:[[['want to','wanna']],[]]}
 assert.deepEqual(connectedAlternatives(sample),['want-to=1','want-to=2','want-to=3'])
 assert.equal(adjust(sample.recipe,'want-to=1'),'us4:ˈaɪ ˈwɑnt ˌtə ˈliv.')
 assert.equal(adjust('us4:ˈwʌt ɪt?','what-it=1'),'us4:ˈwʌtɪt?')
 assert.equal(adjust('us4:ˈwʌt ɪts','what-it=1'),null)
 assert.equal(adjust('us4:ˈwʌt, ɪt','what-it=1'),null)
 assert.equal(adjust('us4:ˈwɑnt tə ˈwɑnt tə','want-to=1'),null)
 assert.equal(adjust('us4:wɚ ˈkʌmɪŋ.','were-link=1'),'us4:ˈwɚ ˈkʌmɪŋ.')
 for(const change of [{id:'en:I want today.'},{id:'en:I want to want to.'},{diff:[[],[]]},
   {recipe:'us4:ˈaɪ ˈwɑnt tu ˈliv.'},{recipe:'ipa3:ˈwɑnt tə'},{id:'ko:want to'}])
  assert.deepEqual(connectedAlternatives({...sample,...change}),[])
})
test('a short phrase uses the complete K3 take only for the reviewed text and reading',()=>{
 assert.equal(connectedReading('en:Eat up','us2:ˈit ˈʌp.'),'ipa3-after-us:ˈit ˈʌp')
 for(const [key,[source,recipe]] of shortTakes){
  assert.equal(takes.has(key),false)
  assert.match(recipe,/^ipa3-(?:after-us|phones):.+/)
  for(const stage of ['us2:','us3:']){
   assert.equal(connectedReading(key,stage+source),recipe)
   assert.notEqual(connectedReading(key,stage+source+'!'),recipe)
   assert.notEqual(connectedReading(key+'?',stage+source),recipe)
  }
  assert.equal(connectedReading(key,'us4:'+source),'us4:'+source)
  assert.equal(connectedReading(key,recipe),recipe)
 }
})
test('a changed word, pronunciation, or renderer never inherits a previous take',()=>{
 for(const [key,[expected,actual]]of takes){
  assert.notEqual(actual,expected)
  for(const stage of ['us2:','us3:']){
   assert.equal(connectedReading(key,stage+expected),'us4:'+actual)
   assert.notEqual(connectedReading(key,stage+expected+'!'),'us4:'+actual)
  }
  for(const stage of ['ipa3:','ipa3-first:','ko:','us4:']){
   assert.equal(connectedReading(key,stage+expected),stage+expected)
  }
 }
 assert.equal(connectedReading('en:first stop','us2:tə ˈstɑp.'),'us4:tə ˈstɑp.')
 assert.equal(connectedReading('ko:가','us3:ɡɑ.'),'us3:ɡɑ.')
})
test('both kinds of joined readings survive export and reject stale pronunciations',()=>{
 const samples=[
  ['en:Do you want to collect seashells with me?','du ju ˈwɑnt tə kəˈlɛkt ˈsiˌʃɛlz wɪð ˈmi?','want-to=1'],
  ['en:I thought I understood what it meant to be a baker','ˈaɪ ˈθɔt ˈaɪ ˌʌndɚˈstʊd ˈwʌt ɪt ˈmɛnt tə ˈbi ə ˈbeɪkɚ.','what-it=1'],
 ]
 mkdirSync('.local',{recursive:true})
 const root=mkdtempSync('.local/merged-audio-').replaceAll('\\','/')
 try{
  for(const [index,[key,reading,mode]] of samples.entries()){
   const selected=focus.get(key)
   assert.equal(selected[0],mode)
   const expected=adjust('us4:'+reading,mode)
   assert.ok(expected)
   assert.equal(connectedReading(key,'us2:'+reading),expected)
   assert.equal(connectedReading(key,'us3:'+reading+'!'),'us4:'+reading+'!')
   mkdirSync(root+'/'+index)
   writeFileSync(root+'/'+index+'/selected-readings.mjs','export const focus=new Map([\n '+JSON.stringify([key,selected])+',\n])\n')
  }
  const a=root+'/0',b=root+'/1',out=root+'/output'
  const saved=combine(out,a,b)
  assert.equal(saved.selected,2)
  assert.deepEqual(combine(out,b,a),saved)
  const before=readFileSync(saved.file,'utf8')
  assert.throws(()=>combine(out,a),/fresh selection/)
  assert.throws(()=>combine(out,a,a),/duplicate/)
  const file=b+'/selected-readings.mjs'
  writeFileSync(file,readFileSync(file,'utf8').replace('what-it=1','what-it=1,missing=1'))
  assert.throws(()=>combine(out,a,b),/Unknown choice/)
  assert.equal(readFileSync(saved.file,'utf8'),before)
 }finally{
  if(/^\.local\/merged-audio-[A-Za-z0-9]+$/.test(root))rmSync(root,{recursive:true})
 }
})
