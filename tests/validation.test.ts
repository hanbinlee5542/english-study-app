import {checkEvidence,evidenceStamp,countUnique} from './validationEvidence'
import {expect,it} from 'vitest'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {baseItems,loadLessons,loadLexicon} from '../src/content/bank'
import {decodeLessons,decodeTextPack} from '../src/content/lessons'
import {wordLinks,sentenceReading,notation} from '../src/content/reading'
import {formCandidates} from '../src/content/forms'
import {allMeanings,bookmark,inSense,savedItem} from '../src/domain/senses'
import {asWords,check,solutions} from '../src/domain/grade'
import {fitsBlank} from '../src/domain/blank'
import {hintsFor} from '../src/domain/hints'
import {filterItems,plan,question,suggested,testQuestion,useable} from '../src/domain/plan'
import {initialConfig,initialProfile,grades,emptyMeta,taskTypes,type Question} from '../src/domain/model'
import {askedItem,begin,edit,next,submit,setSession} from '../src/domain/session'
import {acrossGrades,dailyExpression,optionalMaterial,studyConfig,verifiedBank} from '../src/domain/recommendation'
import {previewNotice,canStudy,unitKey,contentStamp,materialState,receipts,readReceipts} from '../src/domain/validation'
import {buildProgress} from '../src/domain/progress'
import {verify} from '../src/domain/backup'

const bundled=baseItems.slice()
loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
const lookup=new Map(baseItems.map(i=>[i.id,i]))
const word=(en:string)=>lookup.get('base-'+en)!
const entries=baseItems.flatMap(item=>(item.senses??[item]).map(s=>inSense(item,s.ko)))
const units=new Map(entries.map(i=>[unitKey(i),i]))
// Preserve the original membership of the v1.1.2 regression suites even
// for meanings now introduced earlier. Never lower a suite's case count.
const earlierB1=new Map<string,string>()
let originalBatch=''
for(const line of readFileSync('tests/fixtures/v112-b1-words.txt','utf8').split(/\r?\n/)){
 if(!line||line.startsWith('#'))continue
 if(/^@3-b1-(1[2-9]|2[0-4])$/.test(line)){originalBatch=line.slice(1);continue}
 const entry=units.get(line)
 if(!originalBatch||!entry||entry.priorGrade!==3||entry.grade>=3||earlierB1.has(line))throw Error('Incorrect B1 regression case '+line)
 earlierB1.set(line,originalBatch)
}
const originalB1=(batch:string)=>entries.filter(i=>i.level===1&&
 (earlierB1.get(unitKey(i))??receipts.get(unitKey(i))?.batch)===batch)
const report=process.env.DAYLING_STATUS==='1'||process.env.npm_lifecycle_event==='validation'
const issues=checkEvidence(entries,receipts,report)
const changedLinks=new Set(issues)
const aliases=countUnique(entries)
const batches=grades.map((name,g)=>{
 const rows=entries.filter(i=>i.grade===g)
 const all=rows.filter(i=>!aliases.has(unitKey(i)))
 const state=(item:typeof entries[number])=>changedLinks.has(unitKey(item))?'pending':materialState(item)
 const issued=rows.filter(item=>state(item)==='verified').length
 const status=all.map(state)
 const changed=all.filter((i,n)=>status[n]!=='verified'&&status[n]!=='excluded'&&receipts.has(unitKey(i)))
 const count=(level:number)=>all.filter(i=>Math.min(i.level,3)===level).length
 const complete=status.filter(s=>s==='verified').length
 const excluded=status.filter(s=>s==='excluded').length
 return {name,total:all.length,word:count(1),phrase:count(2),sentence:count(3),complete,excluded,changed:changed.length,
  pending:all.length-complete-excluded-changed.length,percent:(100*complete/all.length).toFixed(2),
  aliases:rows.length-all.length,aliasOpen:rows.length-all.length-(issued-complete),issued}
})

it('P02 keeps every previously available word sense and phrase, with no automatic hint',()=>{
 const identity=(i:typeof entries[number])=>[i.id,i.ko]
 // This is the eligibility rule from the all-grade trial before the UI change.
 const before=entries.filter(i=>i.level<=2&&canStudy(i))
 const after=entries.filter(i=>useable(i,'spelling'))
 expect(after.map(identity)).toEqual(before.map(identity))
 for(const item of after){
  const q=question(item,'spelling',baseItems)
  if(q.cue!==undefined||q.choices.length||q.words.length||q.gap||q.gapLength||
   q.item!==item.id||askedItem(item,q).ko!==item.ko)throw Error(unitKey(item)+' · P02 prompt')
 }
 for(const id of ['base-apple','base-apology','base-jump','base-leap','phrase:there-is','phrase:there-are']){
  const item=lookup.get(id)!
  const config={...initialConfig,level:item.level,grade:item.grade,query:item.en,queryExact:true}
  expect(filterItems(baseItems,{...config,types:['spelling']}).map(i=>i.id)).toContain(id)
 }
 if(process.env.DAYLING_P02_AUDIT==='1'){
  mkdirSync('.local/p02',{recursive:true})
  writeFileSync('.local/p02/current-questions.json',JSON.stringify(after.map(identity)))
 }
})

it('counts each sense and issued lesson only once, with no stale or orphaned review records',()=>{
 expect(entries.length).toBe(units.size)
 expect(earlierB1.size).toBe(332)
 expect(entries.filter(i=>i.priorGrade===3&&i.grade<3).map(unitKey).sort()).toEqual([...earlierB1.keys()].sort())
 expect(batches.map(v=>v.total+v.aliases)).toEqual([1581,4509,15055,12829,6874,3194,734])
 expect(batches.map(v=>v.total)).toEqual([1581,4507,15053,12826,6869,3190,734])
 expect(aliases.get('base-constraint|제약 조건')).toBe('base-constraint|제약')
 expect(aliases.get('base-ask|질문하다')).toBe('base-ask|묻다')
 expect(aliases.get('base-video|동영상')).toBe('base-video|영상')
 expect(aliases.get('base-appreciate|고마워하다')).toBe('base-appreciate|감사하다')
 expect(aliases.get('base-reliable|믿을 수 있는')).toBe('base-reliable|신뢰할 수 있는')
 expect(aliases.get('base-relevant|관련된')).toBe('base-relevant|관련 있는')
 expect(aliases.has('base-home|집으로')).toBe(false)
 expect(aliases.has('base-home|집에')).toBe(false)
 const errors=[...issues]
 for(const [key,record] of receipts){
  const item=units.get(key)
  if(!item||item.grade!==record.grade||materialState(item)==='pending')errors.push(key+' '+record.batch)
 }
 if(report){
  writeFileSync('.local/validation.json',JSON.stringify(batches,null,2))
  writeFileSync('.local/validation/issues.json',JSON.stringify(errors,null,2))
  writeFileSync('.local/validation/duplicates.json',JSON.stringify(Object.fromEntries(aliases),null,2))
  console.table(batches)
 }
 expect(errors.slice(0,20)).toEqual([])
 expect(batches.map(v=>v.word)).toEqual([915,1584,2975,2782,1844,1008,343])
 for(const b of batches){
  expect(b.complete,b.name).toBe(b.total)
  expect(b.aliasOpen+b.changed+b.pending+b.excluded,b.name).toBe(0)
 }
})

it('A2 distinguishes room capacity from hotel nights and keeps a standalone demonstrative as the subject',()=>{
 const read=(en:string)=>sentenceReading(word('apple'),en).links
 const hotel=read("I'd like to book a room for two nights.")
 const two=read("I'd like to book a room for two.")
 expect(hotel.find(l=>l.token==='for')?.usage?.gloss).toBe('~ 동안')
 expect(hotel.find(l=>l.token==='two')?.usage).toBeUndefined()
 expect(hotel.find(l=>l.token==='nights')?.usage?.gloss).toBe('박')
 expect(two.find(l=>l.token==='two')?.usage?.gloss).toBe('두 명')
 expect(two.find(l=>l.token==='for')?.usage?.gloss).toBe('~을 위한')
 for(const cue of ['does this cost','Does this watch work','Does this camera still work','Do these work']){
  const question=cue.startsWith('does')?'How much '+cue+'?':cue+'?'
  expect(read(question).find(l=>l.grammar==='일반동사 의문문')?.token,question).toBe(cue)
 }
 expect(read('Press any key to start.').find(l=>l.token==='to start')?.grammar).toBe('부정사')
 expect(read('The key to success is practice.').find(l=>l.token==='to success')).toBeUndefined()
 expect(read('The phone is charging.').find(l=>l.token==='charging')?.usage?.gloss).toBe('충전되다')
 expect(read('Someone is charging a phone.').find(l=>l.token==='charging')?.usage).toBeUndefined()
})

it('A2 distinguishes the workplace from the infinitive and explains contextual phrases',()=>{
 const read=(en:string)=>sentenceReading(word('apple'),en)
 for(const travel of ['He rides a motorcycle to work.','I cycle to work twice a week.']){
  const commute=read(travel).links
  expect(commute.find(l=>l.token==='work')?.item.ko,travel).toBe('직장')
  expect(commute.some(l=>l.grammar==='부정사'),travel).toBe(false)
 }
 for(const en of ['They plan to work.','He rides a motorcycle to work on a project.']){
  expect(read(en).links.find(l=>l.token==='to work')?.grammar,en).toBe('부정사')
 }
 expect(read('We left a tip for the excellent service.').links.find(l=>l.token==='left')?.item.ko).toBe('남기다')
 expect(read('I have a reservation for two under Kim.').links.find(l=>l.token==='under')?.usage?.gloss).toBe('~의 이름으로')
 for(const [en,short,long] of [
  ['We set up camp by the river.','set up','마련하다'],
  ['Please roll up the mat.','roll up','돌돌 말다'],
  ['This recipe calls for only three ingredients.','calls for','필요로 하다']
 ])expect(read(en).notes,en).toContainEqual({short,long})
})

it('A2 gives a single explanation of sports phrases and keeps a little before a countable noun separate',()=>{
 const read=(en:string)=>sentenceReading(word('apple'),en)
 for(const [en,short,long,blocked] of [
  ['We made it to the final.','made it to','~에 진출했다','만들다'],
  ['She beat the drum in time with the music.','in time with','~에 박자를 맞춰','시간'],
  ['The winner shook hands with the loser.','shook hands','악수했다','떨다'],
  ['The total came to thirty dollars.','came to','합계가 ~이 되었다','오다'],
  ['The storm cut off the power.','cut off','끊다','자르다']
 ]){
  const {notes,links}=read(en)
  expect(notes,en).toContainEqual({short,long})
  expect(links.some(l=>l.item.ko===blocked),en).toBe(false)
 }
 expect(read('Our team won by one point.').links.find(l=>l.token==='by')?.usage?.gloss).toBe('~ 차로')
 expect(read("There's a little bug on your sleeve.").links.find(l=>l.token==='little')).toMatchObject({ambiguous:false,item:{ko:'작은'}})
 expect(read('Add a little water.').links.find(l=>l.token==='a little')?.item.ko).toBe('조금')
 expect(read('I left my part-time job to take a full-time position.').links.find(l=>l.token==='left')?.usage?.gloss).toBe('그만두다')
 expect(read('I left a comment under her video.').links.find(l=>l.token==='left')?.item.ko).toBe('남기다')
 expect(word('upload').ipa).toBe('ʌpˈloʊd')
})

it('A2 replays the original choices for revised word senses',()=>{
 for(const [name,sense,past,now] of [
  ['key','키','자판','글쇠'],['free','자유로운','자유인','자유롭다'],
  ['line','한 줄','대사','구절'],['offer','제안','특별 판매','입사 제안'],
  ['can','캔','통조림','한 캔'],['smoke','담배를 피우다','담배 피다','담배 피우다'],
  ['downtown','시내로','시내에서','도심 쪽으로'],['express','급행의','속달의','급행으로 가는'],
  ['code','번호','비밀번호','확인 코드']
 ]){
  const entry=word(name)
  const current=inSense(entry,sense)
  const latest=question(current,'spelling',baseItems)
  expect(latest.edition).toBe(1)
  const previous=askedItem(entry,{...latest,edition:undefined})
  expect(previous.meanings).toContain(past)
  expect(previous.meanings).not.toContain(now)
  const restored=askedItem(entry,latest)
  expect(restored.meanings).toContain(now)
  expect(restored.meanings).not.toContain(past)
  const meaning=question(current,'meaning',baseItems)
  expect(check(restored,meaning,past)).toBe('wrong')
  expect(check(restored,meaning,now)).toBe('correct')
  expect(check(previous,{...meaning,edition:undefined},past)).toBe('correct')
  expect(askedItem(entry,question(entry,'spelling',baseItems)).ko).toBe(entry.ko)
 }
})

it('invalidates a changed answer, cue, level, IPA or translation independently of other senses',()=>{
 const home=word('home'),other=inSense(home,'집으로')
 const stamp=contentStamp(home)
 expect(evidenceStamp({...home,example:'This is my home.'})).not.toBe(evidenceStamp({...home,example:'I am at home.'}))
 const row=unitKey(home)+'|0|'+stamp
 const checked=readReceipts({'sample.txt':'@0\n'+row})
 expect(materialState(home,checked)).toBe('verified')
 expect(materialState(other,checked)).toBe('pending')
 for(const change of [{ko:'다른 뜻'},{ipa:'x'},{grade:1},{level:2},{tip:'교정'},{alt:['alternative']},{exampleKo:'수정한 번역'}]){
  expect(materialState({...home,...change},checked)).toBe('pending')
 }
 const blocked=readReceipts({'bad.txt':'@0\n'+row+'|오역'})
 expect(materialState({...home,example:'revision'},blocked)).toBe('excluded')
 expect(()=>readReceipts({'duplicate.txt':'@0\n'+row+'\n'+row})).toThrow(/검증 기록 오류/)
 expect(canStudy({...home,ko:''},'preview')).toBe(false)
 expect(canStudy({...home,id:'user-a'},'verified')).toBe(false)
 expect(canStudy({...home,id:'user-a'},'preview')).toBe(true)
})

it('recommends the selected grade and keeps an explicit preview separate from the home screen',()=>{
 expect(studyConfig(initialConfig,null)).toMatchObject({access:'verified',grade:0})
 expect(studyConfig(initialConfig,4)).toMatchObject({access:'verified',grade:4})
 const manual={...initialConfig,grade:2,access:'preview' as const}
 expect(studyConfig(manual,4)).toMatchObject({grade:2,access:'verified'})
 expect(studyConfig(manual,4,true)).toMatchObject({grade:2,access:'preview'})
 expect(studyConfig(initialConfig,null,true)).toMatchObject({grade:null,access:'preview'})
 const stock=verifiedBank(bundled,0).filter(i=>i.level===1)
 expect(stock.length).toBeGreaterThanOrEqual(4)
 for(const item of stock)expect(question(item,'choice',bundled,0,undefined,undefined,'verified').choices).toHaveLength(4)
 for(let g=0;g<grades.length;g++){
  const phrase=dailyExpression(baseItems,g,new Date(2026,11,24))
  if(phrase)expect([phrase.grade,materialState(phrase)]).toEqual([g,'verified'])
  for(const level of [1,2,3,4,5,6,7,8]){
   const config=studyConfig({...initialConfig,level,types:suggested(level)},g)
   const pool=filterItems(baseItems,config)
   expect(pool.every(i=>i.grade===g&&materialState(i)==='verified')).toBe(true)
  }
 }
})
it('keeps all seven fully reviewed grades and separates a noun phrase from a question with two clauses',()=>{
 expect(batches).toHaveLength(7)
 for(const b of batches){
  expect(b.complete,b.name).toBe(b.total)
  expect([b.pending,b.changed,b.excluded,b.aliasOpen],b.name).toEqual([0,0,0,0])
 }
 const bus=units.get('lesson:voyage-bus|')!
 for(const en of [bus.en,...bus.alt!]){
  const links=sentenceReading(bus,en).links
  expect(links.some(l=>l.token==='bus stop')).toBe(false)
  expect(links.find(l=>l.token==='stop')?.usage?.gloss).toBe('서다')
  expect(links.find(l=>l.token==='downtown')?.usage?.gloss).toBe('시내에서')
  if(en.includes('do I'))expect(links.filter(l=>l.grammar==='일반동사 의문문')).toHaveLength(2)
 }
 expect(sentenceReading(bus,'Is the bus stop near the museum?').links.some(l=>l.item.en==='bus stop')).toBe(true)
 const party=entries.find(i=>i.en.startsWith('I was a little nervous before the party,'))!
 expect(wordLinks(party).some(l=>l.item.en==='there is')).toBe(false)
 expect(wordLinks(party).find(l=>l.token==='there')?.usage?.gloss).toBe('그 자리에 있던')
 expect(sentenceReading(party,'There was a party.').links.some(l=>l.item.en==='there is')).toBe(true)
 const meal=units.get('lesson:stay-rate|')!
 const bag=units.get('lesson:gate-fee|')!
 for(const i of [meal,bag])expect(sentenceReading(i,i.alt![0]).links[0].grammar).toBe('수동태')
 const park=units.get('lesson:housing-parking|')!
 const parking=sentenceReading(park,park.alt![0]).links
 expect(parking.some(l=>l.grammar==='현재진행형')).toBe(false)
 expect(parking.some(l=>l.item.ko==='주차')).toBe(true)
 expect(sentenceReading(park,'Is she parking the car?').links[0].grammar).toBe('현재진행형')
 const melt=units.get('lesson:kitchen-melt|')!
 expect(wordLinks(melt).find(l=>l.token==='has completely melted')?.grammar).toBe('현재완료')
 const rail=units.get('lesson:rail-airport|')!
 expect(askedItem(rail,{...question(rail,'write',baseItems),edition:undefined}).ko).toBe('공항으로 가려면 어느 노선을 타야 하나요?')
 expect(rail.ko).toBe('어느 노선이 공항으로 가나요?')
})
it('checks all 266 A2 expression senses and their example readings including separated verbs',()=>{
 const phrases=entries.filter(i=>i.grade===2&&i.id.startsWith('phrase:'))
 expect(phrases).toHaveLength(266)
 for(const item of phrases){
  expect([item.example,item.exampleKo,item.tip].every(Boolean),unitKey(item)).toBe(true)
  const example=sentenceReading(item,item.example!)
  expect(example.links.filter(v=>v.ambiguous&&!v.usage).map(v=>v.token),item.example).toEqual([])
  expect(example.links.some(v=>v.item.id===item.id&&!v.grammar),item.example).toBe(false)
 }
 const read=(id:string)=>{
  const item=phrases.find(i=>i.id==='phrase:'+id)!
  return sentenceReading(item,item.example!)
 }
 const expression=read('theme-song')
 expect(expression.notes).toContainEqual({short:'by heart',long:'외워서'})
 expect(expression.links.some(v=>v.item.ko==='심장')).toBe(false)
 expect(read('office-supplies').notes).toContainEqual({short:'running low on',long:'~이 얼마 남지 않다'})
 expect(read('order-ahead').links.find(v=>v.token==='pick it up')?.item.ko).toBe('찾으러 가다')
 expect(read('credit-card').links.find(v=>v.token==='by')?.usage?.gloss).toBe('~로')
 expect(read('in-advance').notes).toContainEqual({short:'let us know',long:'저희에게 알려 주세요'})
 expect(read('flat-tire').links.find(v=>v.token==='got')?.usage?.gloss).toBe('문제가 생기다')
})
it('G33 pairs a booking expression with the same-grade question and preserves a ride and a reserved aisle seat',()=>{
 const drills=entries.filter(i=>i.pattern==='travel-phrase'&&i.grade<=2)
 expect(drills).toHaveLength(48)
 for(const drill of drills){
  const sample=units.get('drill:travel-can:'+drill.slot+'|')!
  expect(drill.example).toBe(sample.en)
  expect(drill.exampleKo).toBe(sample.ko)
  expect(drill.grade).toBe(sample.grade)
  expect(sentenceReading(drill,drill.example!).links.filter(l=>l.ambiguous)).toEqual([])
 }
 const travel=entries.filter(i=>i.grade===2&&/^(travel|stay)-/.test(i.pattern??''))
 expect(travel).toHaveLength(519)
 for(const item of travel){
  for(const links of [wordLinks(item),...(item.alt??[]).map(s=>sentenceReading(item,s).links)]){
   expect(links.filter(l=>l.ambiguous).map(l=>l.token),item.id).toEqual([])
   if(item.slot==='book-airport')expect(links.find(l=>l.token==='ride')?.item.ko).toBe('차편')
   if(item.pattern==='travel-online')expect(links.find(l=>l.token==='online')?.usage?.gloss).toBe('온라인으로')
   if(item.pattern==='stay-arrive')expect(links.find(l=>l.grammar==='미래진행형')?.token).toBe("I'll be arriving")
   if(item.pattern==='travel-availability')expect(links.some(l=>l.grammar==='현재진행형')).toBe(false)
  }
 }
 const hike=units.get('drill:travel-phrase:book-mountain|')!
 const guided=sentenceReading(hike,hike.example!)
 expect(guided.links.find(l=>l.token==='guided')?.item.ko).toBe('안내가 있는')
 expect(guided.links.some(l=>l.token==='hike'&&l.item.pos==='동사')).toBe(false)
 expect(guided.notes).toContainEqual({short:'hike',long:'산행'})
 const seat=units.get('drill:travel-reserve:book-aisle|')!
 expect(sentenceReading(seat,seat.alt![0]).links.find(l=>l.token==='reserved')?.item.ko).toBe('예약하다')
 const room=units.get('drill:stay-two:book-room|')!
 expect(wordLinks(room).filter(l=>l.item.en==='two').map(l=>l.usage?.gloss)).toEqual(['두','두 명'])
 expect(wordLinks(room).find(l=>l.token==='nights')?.usage?.gloss).toBe('박')
 expect(askedItem(room,{...question(room,'write',baseItems),edition:undefined}).ko).toBe('2인실에서 이틀 밤 묵으면 얼마인가요?')
})
it('G32 treats have got as a symptom expression and keeps the affected body part visible',()=>{
 const symptoms=entries.filter(i=>i.pattern==='symptom-state'&&i.grade<=2)
 expect(symptoms).toHaveLength(12)
 for(const item of symptoms){
  const alt=sentenceReading(item,item.alt![0]).links
  expect(alt.filter(l=>l.grammar).map(l=>l.grammar),item.en).toEqual(['증상 말하기'])
  expect(alt.some(l=>l.item.en==='get'||l.item.en==='get back'||l.ambiguous),item.en).toBe(false)
 }
 const back=units.get('drill:symptom-state:symptom-back|')!
 expect(sentenceReading(back,back.alt![0]).links.find(l=>l.token==='back')?.usage?.gloss).toBe('허리')
 expect(sentenceReading(back,'I got back from my trip.').links.some(l=>l.item.en==='get back')).toBe(true)
 expect(sentenceReading(back,"I've got a cold drink.").links.some(l=>l.grammar==='증상 말하기')).toBe(false)
 const before=entries.filter(i=>i.grade===2&&i.pattern==='symptom-before')
 expect(before).toHaveLength(12)
 for(const item of before)expect(sentenceReading(item,item.alt![0]).links.find(l=>l.token==='had')?.item.ko).toBe('증상이 있다')
 const nose=units.get('drill:symptom-state:symptom-nose|')!
 expect(nose.ko).toBe('코가 막혀요.')
 expect(askedItem(nose,{...question(nose,'write',baseItems),edition:undefined}).ko).toBe('코막힘이 있어요.')
})

it('G32 checks less pain, daily routines and destinations in all symptom and habit frames',()=>{
 const items=entries.filter(i=>i.grade===2&&/^(body|symptom|habit)-/.test(i.pattern??''))
 expect(items).toHaveLength(365)
 for(const item of items){
  const readings=[wordLinks(item),...[...(item.alt??[]),item.example].flatMap(s=>s?[sentenceReading(item,s).links]:[])]
  for(const links of readings){
   expect(links.filter(l=>l.ambiguous).map(l=>l.token),item.id).toEqual([])
   if(item.slot==='habit-bike')expect(links.find(l=>l.item.en==='work')?.item.ko).toBe('직장')
   if(item.pattern==='body-less')expect(links.find(l=>l.token==='did')?.usage?.gloss).toContain('hurt')
   if(item.pattern==='body-ask')expect(links.find(l=>l.token==='Could')?.item.ko).toBe('해 주시겠어요')
   if(item.pattern==='habit-decide')expect(links.some(l=>l.token==='on'&&l.item.ko==='위에')).toBe(false)
  }
 }
 const sugar=units.get('drill:habit-start:habit-sugar|')!
 expect(sentenceReading(sugar,sugar.en).notes).toContainEqual({short:'cutting back on',long:'~의 섭취를 줄이다'})
 const phone=units.get('drill:habit-base:habit-phone|')!
 expect(sentenceReading(phone,phone.example!).notes).toContainEqual({short:'put my phone away',long:'휴대폰을 치워 두다'})
})
it('distinguishes lost property and objects held for a moment across all A2 answers',()=>{
 const items=entries.filter(i=>i.grade===2&&i.pattern?.startsWith('object-'))
 expect(items).toHaveLength(803)
 for(const item of items){
  for(const links of [wordLinks(item),...(item.alt??[]).map(s=>sentenceReading(item,s).links)]){
   expect(links.filter(l=>l.ambiguous).map(l=>l.token),item.id).toEqual([])
   const word=(en:string)=>links.find(l=>l.item.en===en)
   if(item.pattern==='object-home')expect(word('leave')?.usage?.gloss).toBe('두고 오다')
   if(item.pattern==='object-ask')expect(word('hold')?.usage?.gloss).toBe('들고 있다')
   if(item.pattern==='object-call'||item.pattern==='object-run')expect(word('find')?.item.ko).toBe('찾다')
   if(item.pattern==='object-call')expect(word('me')?.usage?.gloss).toBe('저에게')
   if(item.pattern==='object-class')expect(word('back')?.usage?.gloss).toBe('다시')
   if(item.pattern==='object-return')expect(word('who')?.usage?.gloss).toBe('앞의 사람을 설명하는 말')
   if(item.slot==='mine-transit')expect(word('transit')).toBeUndefined()
  }
 }
 const card=units.get('drill:object-call:mine-transit|')!
 expect(sentenceReading(card,card.alt![0]).notes).toContainEqual({short:'transit card',long:'교통 카드'})
 expect(sentenceReading(card,'I find this useful.').links.find(l=>l.item.en==='find')).not.toMatchObject({item:{ko:'찾다'},ambiguous:false})
 const ask=units.get('drill:object-ask:mine-sun|')!
 expect(ask.ko).toBe('제 햇빛 차단용 모자를 잠깐 들고 있어 주실래요?')
 expect(askedItem(ask,{...question(ask,'write',baseItems),edition:undefined}).ko).toBe('제 햇볕 가리개 모자를 잠깐 들어 주실래요?')
})

it('can widen the lesson across verified grades without opting into pending or personal material',()=>{
 const book=word('book')
 const second=book.senses!.find(s=>s.ko==='예약하다')!
 const mixed={...book,senses:book.senses!.map(s=>s!==second?s:{...s,tip:'수정 후 확인 중'})}
 const own={...word('car'),id:'user-extra'}
 const blocked={...word('dog'),id:'base-no-meaning',ko:'',senses:undefined}
 const stock=[mixed,own,word('manager'),blocked]
 const c={...initialConfig,allGrades:true,access:'verified' as const}
 expect(acrossGrades(c)).toBe(true)
 expect(acrossGrades({...initialConfig,access:'preview'})).toBe(true)
 expect(acrossGrades({...c,allGrades:false,access:'preview'})).toBe(false)
 expect(acrossGrades({...c,grade:1})).toBe(false)
 expect(studyConfig(c,2)).toMatchObject({grade:2,access:'verified'})
 expect(optionalMaterial(stock,1,0)).toEqual({pending:false,personal:true})
 expect(optionalMaterial(stock,1,1)).toEqual({pending:true,personal:false})
 expect(optionalMaterial(stock,1,null)).toEqual({pending:true,personal:true})
 expect(optionalMaterial(stock,8,null)).toEqual({pending:false,personal:false})
 const wide=studyConfig(c,null,false,acrossGrades(c))
 expect(wide).toMatchObject({grade:null,access:'verified'})
 expect(filterItems(stock,wide).map(x=>x.en)).toEqual(['book','manager'])
 expect(filterItems(stock,{...wide,query:'예약하다'})).toHaveLength(0)
 expect(filterItems(stock,{...wide,query:'예약하다',access:'preview'}).map(i=>i.ko)).toEqual(['예약하다'])
 const direct=studyConfig({...c,grade:1},null,false,true)
 expect(direct.grade).toBe(1)
 expect(filterItems(stock,direct).some(x=>x.ko==='예약하다')).toBe(false)
})

it('uses approved answers and distractors for diagnosis even in the bundled offline fallback',()=>{
 const unavailable={...word('car'),id:'base-pending-diagnostic',ko:'임시 뜻',senses:undefined}
 const stock=[...bundled,unavailable]
 const used:string[]=[]
 for(let n=0;n<14;n++){
  const q=testQuestion(stock,n%7,used)
  const item=askedItem(stock.find(i=>i.id===q.item)!,q)
  expect(materialState(item)).toBe('verified')
  expect(used).not.toContain(q.item)
  expect(q.choices).toHaveLength(4)
  expect(item.grade).toBe(n%7)
  expect(new Set(q.choices).size).toBe(4)
  expect(q.choices.every(v=>grades.some((_,g)=>verifiedBank(stock,g).some(i=>i.level===1&&i.ko===v)))).toBe(true)
  if(verifiedBank(stock,item.grade).filter(i=>i.level===1).length<4)expect(()=>question(item,'choice',stock,0,undefined,undefined,'verified')).toThrow(/보기 네 개/)
  used.push(q.item)
 }
 expect(()=>testQuestion([unavailable],0,[])).toThrow(/진단에 쓸 단어/)
 expect(()=>testQuestion([word('car'),unavailable],0,[])).toThrow(/진단에 쓸 보기/)
})

it('honors seven, zero and incomplete inventories without widening during reviews or endless practice',()=>{
 const rows=['book','house','apple','music','sun','car','dog'].map(word)
 const pending={...word('chair'),id:'base-uncertain',en:'unscreened'}
 const extra=[pending,{...word('water'),id:'user-mine'},word('manager')]
 const stock=[...rows,...extra]
 expect(previewNotice(stock.map(item=>({item})))).toBe('검토 중인 문제 1개 포함')
 expect(previewNotice(rows.map(item=>({item})))).toBe('')
 const config=studyConfig({...initialConfig,size:0,review:100},null)
 const pool=filterItems(stock,config)
 const classic=studyConfig(initialConfig,null,true)
 expect(filterItems(stock,classic).length).toBe(10)
 expect(filterItems(extra,config)).toHaveLength(0)
 expect(pool).toHaveLength(7)
 const p=initialProfile()
 p.meta[word('book').id]={...emptyMeta(),...bookmark(inSense(word('book'),'예약하다'))}
 for(const [index,item] of [inSense(word('book'),'예약하다'),pending,word('manager'),word('apple')].entries()){
  const q=question(item,'spelling',baseItems)
  const session=begin('다른 이력',[q])
  p.attempts[q.id]={id:q.id,qid:q.id,session:session.id,answer:'miss',item:item.id,sense:item.ko,type:q.type,time:1000+index,updated:1000+index,
   duration:2,assessment:false,result:'wrong',hint:false,rating:1,retry:0}
 }
 const progress=buildProgress(p.attempts)
 const fixed=plan({pool,types:config.types,size:10,ratio:100,progress,meta:p.meta,grade:0,scope:config,recommended:true})
 expect(fixed.rows).toHaveLength(7)
 expect(fixed.scheduled).toBe(1)
 expect(fixed.reviews).toBe(1)
 expect(fixed.fresh).toBe(6)
 expect(fixed.rows.find(r=>r.item.en==='book')?.item.ko).toBe('책')
 const questions=fixed.rows.map(({item,type})=>question(item,type,stock,0,undefined,undefined,'verified'))
 const session=begin('기초 어휘',questions,'endless',[],config.types,0)
 session.criteria=config
 let current=setSession(p,session)
 let missed=false
 for(let n=0;n<25;n++){
  const s=current.sessions[session.id],q=s.queue[s.cursor]
  const item=askedItem(lookup.get(q.item)!,q)
  if(!missed&&q.item==='base-book')missed=true
  current=edit(current,s.id,{draft:solutions(item,q)[0]})
  const marked=submit(current,s.id,q.id,item,q.item==='base-book'&&!q.retry&&n<7,Date.now()+200*n,stock)
  current=next(marked,s.id,marked.sessions[s.id].submitted!,stock)
 }
 const issued=current.sessions[session.id].queue
 expect(missed).toBe(true)
 expect(issued.length).toBeGreaterThan(25)
 expect(issued.every(q=>rows.some(i=>i.id===q.item)&&(!q.sense||q.sense===lookup.get(q.item)?.ko))).toBe(true)
 expect(issued.some(q=>q.item==='base-book'&&q.retry>0)).toBe(true)
 expect(savedItem(word('book'),current.meta['base-book']).ko).toBe('예약하다')
 expect(initialProfile().prefs.assessed).toBeNull()
})

it('keeps the sleeping sense of dream separate from hope while restoring older answer keys',()=>{
 const dream=word('dream')
 const current=question(inSense(dream,'꿈'),'meaning',baseItems)
 const goal=question(inSense(dream,'희망'),'meaning',baseItems)
 expect(current.edition).toBe(1)
 expect(goal.edition).toBeUndefined()
 expect(check(askedItem(dream,goal),goal,'꿈')).toBe('correct')
 expect(check(askedItem(dream,goal),goal,'희망')).toBe('correct')
 for(const q of [current,{...current,edition:undefined},{...current,edition:undefined,sense:undefined}]){
  const s=begin('꿈의 뜻',[q])
  const state=edit(setSession(initialProfile(),s),s.id,{draft:'희망'})
  const restored=verify(JSON.parse(JSON.stringify(state)),lookup)
  const item=askedItem(dream,q)
  expect(check(item,q,'꿈')).toBe('correct')
  const profile=submit(restored,s.id,q.id,item,false,Date.now(),baseItems)
  const [attempt]=Object.values(profile.attempts)
  expect(attempt.result).toBe(q.edition?'wrong':'correct')
  expect(attempt.edition).toBe(q.edition)
  expect(verify(profile,lookup).sessions[s.id].submitted).toBe(attempt.id)
  expect(askedItem(dream,{...q,edition:attempt.edition,sense:attempt.sense}).meanings).toEqual(item.meanings)
  if(q.edition){
   const retry=next(profile,s.id,attempt.id,baseItems).sessions[s.id].queue[1]
   expect(retry).toMatchObject({sense:'꿈',edition:1,retry:2})
   expect(check(askedItem(dream,retry),retry,'희망')).toBe('wrong')
  }
 }
 for(const changed of [{...current,edition:2},{...goal,edition:1},{...current,item:'user-dream'}]){
  const state=setSession(initialProfile(),begin('허용하지 않는 버전',[changed]))
  expect(()=>verify(state,lookup)).toThrow()
 }
})

it('explains beginner examples with their own usage while keeping the dictionary key',()=>{
 const at=(en:string,token:string)=>wordLinks({id:'sample',en,ko:'테스트',grade:0,topic:'일상',level:3}).find(l=>l.token===token)
 for(const [en,token,display,meaning] of [
  ['My dad is on the train.','on','~에 타고','~에 타고'],
  ['The clock is on the wall.','on','~에 붙어','위에'],
  ['Cook the meat for ten minutes.','for','~ 동안','위해'],
  ['The train leaves at noon.','at','~에','에서'],
  ['I eat chicken and rice for lunch.','for','~로','위해'],
  ['The boy in the blue shirt is my friend.','in','~을 입은','~을 입은'],
  ['Look at the moon.','at','~을 향해','~을 향해']
 ]){
  const link=at(en,token)!
  expect(link.usage?.gloss??link.item.ko,en).toBe(display)
  expect(link.item.ko).toBe(meaning)
  expect(bookmark(link.item).sense).toBe(meaning)
 }
 const directions=sentenceReading(word('sun'),'The sun rises in the east and sets in the west.').links.filter(l=>l.token==='in')
 expect(directions.map(l=>l.usage?.gloss)).toEqual(['~에서','~으로'])
 expect(directions.map(l=>bookmark(l.item).sense)).toEqual(['안에','안에'])
 expect(at('This gift is for you.','for')?.usage).toBeUndefined()
 expect(at('We took a short trip during our vacation.','took')).toMatchObject({ambiguous:true,usage:{gloss:'여행을 가다'}})
 expect(at('Take a step back.','Take')).toMatchObject({ambiguous:true,usage:{gloss:'걸음을 내딛다'}})
 expect(at('The ship left the port at noon.','left')?.item.ko).toBe('떠나다')
 expect(at('She left her keys at home.','left')?.item.ko).toBe('남기다')
 expect(at('I left the rice in the rice cooker.','left')?.item.ko).toBe('남기다')
 expect(at('I left a voicemail for my teacher.','left')?.item.ko).toBe('남기다')
 expect(at('Was that a whale or a dolphin?','that')?.item.ko).toBe('저것')
 expect(at('I bit my lower lip.','bit')?.item.en).toBe('bite')
 expect(at('The barista drew a heart on my cappuccino.','heart')?.item.ko).toBe('하트 모양')
 const restroom=sentenceReading(word('restroom'),word('restroom').example!)
 expect(restroom.notes).toContainEqual({short:'Excuse me',long:'실례합니다'})
 expect(restroom.links.some(l=>l.item.ko==='변명')).toBe(false)
 expect(word('t-shirt').ipa).toBe('ˈtiˌʃɝt')
 const lot=inSense(word('lot'),'많음')
 const amount=question(lot,'meaning',baseItems)
 expect(amount.edition).toBe(1)
 expect(askedItem(lot,{...amount,edition:undefined}).meanings).toEqual(['무리'])
 expect(check(lot,amount,'무리')).not.toBe('correct')
 expect(at('We travel by train every summer.','train')?.item.ko).toBe('기차')
 expect(at('We train every summer.','train')?.item.ko).toBe('훈련하다')
 expect(at('Can you eat noodles with chopsticks?','with')?.usage?.gloss).toBe('~로')
 expect(at('Is that a horse?','that')?.item.ko).toBe('저것')
 expect(at('Can you show me that dance?','that')?.item.ko).toBe('그')
 const drawing=units.get('drill:object-lend:mine-picture|')!
 expect(wordLinks(drawing).find(l=>l.token==='drawing')).toMatchObject({ambiguous:false,item:{en:'drawing',ko:'그림'}})
 expect(sentenceReading(word('apple'),word('apple').example!).links.some(l=>l.item.en==='apple')).toBe(false)
})

it('keeps issued A1 instructions and order wording separate from corrected versions',()=>{
 const drill=(name:string)=>units.get('drill:'+name+'|')!
 for(const [name,oldEn,oldKo] of [
  ['order-for-friend:fries','I ordered an order of fries for my friend.','친구를 위해 감자튀김 하나를 주문했어요.'],
  ['task-now:doc-open','Open the attachment now.','지금 첨부 파일을 열어요.'],
  ['venue-closed:city-hall','City hall was closed yesterday.','어제는 시청이 문을 닫았어요.']
 ]){
  const item=drill(name)
  const q=question(item,'write',baseItems,0,undefined,undefined,'verified')
  expect(q.edition).toBeGreaterThan(0)
  const previous={...q,edition:undefined}
  const s=begin('편집 전 문제',[previous])
  const restored=verify(JSON.parse(JSON.stringify(setSession(initialProfile(),s))),lookup)
  const issued=askedItem(item,restored.sessions[s.id].queue[0])
  expect([issued.en,issued.ko]).toEqual([oldEn,oldKo])
  expect(check(issued,previous,oldEn,true)).toBe('correct')
  expect(askedItem(item,q)).toMatchObject({en:item.en,ko:item.ko})
  expect([item.en,item.ko]).not.toEqual([oldEn,oldKo])
 }
 const action=drill('task-fail:doc-save')
 const read=(en:string)=>sentenceReading(action,en).links.filter(l=>l.item.en==='save')
 expect(read(action.alt![0])[0]).toMatchObject({ambiguous:false,item:{ko:'저장하다'}})
 expect(read('We should save some money.').some(l=>!l.ambiguous&&l.item.ko==='저장하다')).toBe(false)
 const meal=drill('order-me:strawberry-shake')
 const {notes,links}=sentenceReading(meal,meal.alt![0])
 expect(notes).toContainEqual({short:'strawberry shake',long:'딸기 셰이크'})
 expect(links.find(l=>l.token==='have')).toMatchObject({ambiguous:false,item:{ko:'주문하다'}})
 expect(links.some(l=>l.item.ko==='떨다')).toBe(false)
 expect(sentenceReading(meal,'I will have time.').links.find(l=>l.token==='have')).not.toMatchObject({ambiguous:false,item:{ko:'주문하다'}})
})

it('separates wearing an item from a location and keeps object readings in approved paraphrases',()=>{
 const drill=(name:string)=>units.get('drill:'+name+'|')!
 const coat=drill('object-table:mine-coat')
 expect(wordLinks(coat).some(l=>l.item.en==='put on')).toBe(false)
 expect(wordLinks(coat).map(l=>l.item.ko)).toEqual(expect.arrayContaining(['놓다','외투','위에','탁자']))
 expect(sentenceReading(coat,'Please put your coat on.').links.find(l=>l.item.en==='put on')?.item.ko).toBe('입다')
 for(const [name,meaning] of [['shop-head:shop-cap','써 보다'],['shop-wear:shop-watch','착용해 보다'],['shop-try:shop-tee','입어 보다']]){
  const item=drill(name)
  for(const links of [wordLinks(item),...item.alt!.map(s=>sentenceReading(item,s).links)]){
   const phrase=links.find(l=>l.item.en==='try on')!
   expect(phrase.usage?.gloss??phrase.item.ko).toBe(meaning)
   expect(links.some(l=>l.item.en==='on')).toBe(false)
  }
 }
 const fan=drill('shop-take:shop-fan')
 expect(sentenceReading(fan,fan.alt![0]).links.find(l=>l.token==='fan')).toMatchObject({ambiguous:false,item:{ko:'선풍기'}})
 expect(sentenceReading(fan,'This fan is here.').links.find(l=>l.token==='fan')?.ambiguous).toBe(true)
 const cold=drill('symptom-state:symptom-cold')
 const symptoms=sentenceReading(cold,cold.alt![0]).links
 expect(symptoms.filter(l=>l.grammar).map(l=>l.grammar)).toEqual(['증상 말하기'])
 expect(symptoms.find(l=>l.token==='cold')?.item.ko).toBe('감기')
 expect(sentenceReading(cold,"I've got a cold drink.").links.some(l=>l.grammar==='증상 말하기')).toBe(false)
 const old=askedItem(cold,{...question(cold,'choice',baseItems),edition:undefined})
 expect(old.ko).toBe('감기 증상이 있어요.')
 expect(cold.ko).toBe('감기에 걸렸어요.')
})

it('restores a published lesson and phrase at the edition first issued, including retries',()=>{
 const coffee=lookup.get('lesson:share-two')!
 const train=lookup.get('phrase:subway-line')!
 for(const [item,oldAnswer] of [[coffee,'커피 두 잔 주세요. 한 잔은 우유를 넣고 한 잔은 빼 주세요.'],[train,'지하철 선로']] as const){
  const latest=question(item,'meaning',baseItems,0,undefined,undefined,'verified')
  expect(latest.edition).toBe(1)
  for(const q of [latest,{...latest,edition:undefined}]){
   const s=begin('교정 전후',[q])
   const restored=verify(JSON.parse(JSON.stringify(setSession(initialProfile(),s))),lookup)
   const shown=askedItem(item,restored.sessions[s.id].queue[0])
   expect(check(shown,q,oldAnswer)==='correct').toBe(!q.edition)
   const skipped=submit(restored,s.id,q.id,shown,true,Date.now(),baseItems)
   const id=skipped.sessions[s.id].submitted!
   const retry=next(skipped,s.id,id,baseItems).sessions[s.id].queue[1]
   expect(retry.edition).toBe(q.edition)
   expect(askedItem(item,retry).ko).toBe(shown.ko)
   expect(askedItem(item,retry).meanings).toEqual(shown.meanings)
  }
  const bad=setSession(initialProfile(),begin('없는 교정판',[{...latest,edition:2}]))
  expect(()=>verify(bad,lookup)).toThrow(/버전/)
 }
 for(const id of ['there-is','there-are','a-few','a-little']){
  const q=question(lookup.get('phrase:'+id)!,'spelling',baseItems)
  expect(q.item).toBe('phrase:'+id)
  expect(q.cue).toBeUndefined()
 }
 const location=lookup.get('lesson:routine-breakfast')!
 for(const en of [location.en,...location.alt!]){
  const verb=sentenceReading(location,en).links.find(l=>l.token==='leave')!
  expect(verb).toMatchObject({ambiguous:false,item:{ko:'떠나다'}})
 }
})

for(const [grade,batch] of batches.entries())if(batch.issued)it(batch.name+' runs every released sense through grading, hints, distractors and backup',()=>{
 const pool=verifiedBank(baseItems,grade)
 expect(pool.length).toBe(batch.issued)
 const allowed=new Set(pool.map(i=>i.ko))
 const problems:string[]=[]
 const checks:Record<string,number>={}
 function verifyStored(questions:Question[]){
  if(!questions.length)return
  const s=begin('복원 시험',questions)
  const p=verify(JSON.parse(JSON.stringify(setSession(initialProfile(),s))),lookup)
  for(const q of p.sessions[s.id].queue){
   const item=askedItem(lookup.get(q.item)!,q)
   if(item.grade!==grade||!canStudy(item,'verified')||q.sense&&item.ko!==q.sense)problems.push(q.item+' 복원')
  }
 }
 let saved:Question[]=[]
 for(const item of pool){
  const key=unitKey(item)
  if(item.level===1&&(!item.pos||!item.ipa))problems.push(key+' 품사 또는 발음')
  if(item.level===1&&(!item.example||!item.exampleKo))problems.push(key+' 예문')
  if(grade>=4){
   const texts=[item.example,...item.level>1?item.alt??[]:[]]
   const readings=[...item.level>1?[wordLinks(item)]:[],...texts.flatMap(s=>s?[sentenceReading(item,s).links]:[])]
   for(const links of readings){
    for(const link of links)if(link.ambiguous)problems.push(key+' 다의어 '+link.token)
   }
  }
  for(const type of taskTypes){
   if(!useable(item,type))continue
   checks[type]=(checks[type]??0)+1
   const q=question(item,type,baseItems,0,undefined,undefined,'verified')
   const answers=solutions(item,q)
   for(const value of answers){
    if(!value||check(item,q,value,false,baseItems)!=='correct'||check(item,q,value,true,baseItems)!=='correct')problems.push(key+' '+type+' 정답 '+value)
   }
   if(check(item,q,'qxz 검증 오답',false,baseItems)==='correct')problems.push(key+' '+type+' 오답')
   if(type==='choice'||type==='listen'){
    const valid=q.choices.filter(answer=>allMeanings(item).includes(answer))
    if(q.choices.length!==4||new Set(q.choices).size!==4||valid.length!==1||valid[0]!==item.ko||!q.choices.every(t=>allowed.has(t)))problems.push(key+' 보기')
    if(q.choices.some(v=>v!==item.ko&&check(item,q,v)!=='wrong'))problems.push(key+' 보기 채점')
   }
   const words=asWords(item.en)
   if(type==='order'&&(words.length!==q.words.length||[...q.words].sort((a,b)=>a-b).some((v,n)=>v!==n)))problems.push(key+' 배열')
   if(type==='blank'&&!fitsBlank(words,q))problems.push(key+' 빈칸')
   const hints=hintsFor(item,q)
   if(['listen','dictate','speak'].includes(type)&&(hints.example||hints.tip))problems.push(key+' 듣기 단서')
   if(type==='spelling'&&hints.example&&!hints.example.includes('_____'))problems.push(key+' 예문 가림')
   saved.push(q)
   if(saved.length===200){verifyStored(saved);saved=[]}
  }
 }
 verifyStored(saved)
 expect(problems.slice(0,30)).toEqual([])
 if(grade===0)expect(Object.keys(checks).sort()).toEqual([...taskTypes].sort())
 if(report){
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/tasks-'+grade+'.json',JSON.stringify(checks,null,2))
 }
},120000)
it('keeps A2 question verbs, superlatives and natural combinations together in examples',()=>{
 const read=(en:string)=>sentenceReading(word('apple'),en)
 for(const [en,verb] of [['Does anybody have a pen?','Does anybody have'],['Did you two make this table yourselves?','Did you two make']]){
  expect(read(en).links.find(l=>l.grammar==='일반동사 의문문')?.token).toBe(verb)
 }
 const at=(en:string,token:string)=>read(en).links.find(l=>l.token===token)
 expect(at('Which route takes the least time?','least')?.item.ko).toBe('가장 적은')
 expect(at('My neighbor is blind and reads books in braille.','books')?.item.ko).toBe('책')
 const yard='We picked up the dead leaves in the yard.'
 expect(at(yard,'picked up')?.item.ko).toBe('줍다')
 expect(at(yard,'leaves')?.item.ko).toBe('잎')
 expect(at('We crossed a little stream.','little')?.item.ko).toBe('작은')
 expect(at('This box is lighter than that one.','lighter')?.usage?.gloss).toBe('더 가벼운')
 const color=read("I'd like a lighter shade of blue.")
 expect(color.notes).toContainEqual({short:'lighter',long:'더 밝은 (light의 비교급)'})
 expect(color.links.some(l=>l.item.ko==='가벼운')).toBe(false)
 const cough=inSense(word('cough'),'기침')
 const q=question(cough,'meaning',baseItems)
 expect(q.edition).toBe(1)
 expect(check(askedItem(cough,q),q,'마른기침')).toBe('wrong')
 expect(check(cough,q,'기침')).toBe('correct')
 const old={...q,edition:undefined}
 expect(check(askedItem(cough,old),old,'마른기침')).toBe('correct')
})
it('keeps local meanings in an A2 example and shows plural possessives as written',()=>{
 const read=(en:string)=>sentenceReading(word('apple'),en)
 for(const [en,token,gloss,misreading] of [
  ['Actually, my name is June.','June','준 (이름)','6월'],
  ['The lights suddenly went out.','went out','꺼졌다','밖으로'],
  ['The window frame needs a new coat of paint.','coat of paint','한 겹의 페인트칠','외투'],
  ['The fish got off the hook.','got off','빠져나왔다','내리다'],
  ['Would you like still or sparkling water?','still','탄산이 없는','여전히']
 ]){
  const {links,notes}=read(en)
  expect(notes,en).toContainEqual({short:token,long:gloss})
  expect(links.some(l=>l.item.ko===misreading),en).toBe(false)
 }
 expect(read('We meet in June.').links.find(l=>l.token==='June')?.item.ko).toBe('6월')
 expect(read('Please put on your coat.').links.find(l=>l.token==='coat')?.item.ko).toBe('외투')
 expect(read('We went out.').notes.some(n=>n.long==='꺼졌다')).toBe(false)
 expect(read('I got off the bus.').links.find(l=>l.token==='got off')?.item.ko).toBe('내리다')
 for(const mark of ["'",'’']){
  const {links}=read('Does the kids'+mark+' menu include mac and cheese?')
  expect(links.find(l=>l.grammar)?.token).toBe("Does the kids' menu include")
  expect(links.find(l=>l.token==="kids'")).toMatchObject({item:{en:'kid'},usage:{gloss:'어린이용'}})
 }
 const welcome=inSense(word('welcome'),'환영받는')
 const current=question(welcome,'meaning',baseItems)
 const issued={...current,edition:undefined}
 expect(check(welcome,current,'환영하는')).toBe('wrong')
 expect(check(askedItem(welcome,issued),issued,'환영하는')).toBe('correct')
 expect(check(welcome,current,'환영받다')).toBe('correct')
})
it('separates A2 nouns and duration phrases from verb constructions in examples',()=>{
 const read=(en:string)=>sentenceReading(word('apple'),en)
 const at=(en:string,token:string)=>read(en).links.find(l=>l.token===token)
 const gift=read('Is gift wrapping included in the price?')
 expect(gift.links.filter(l=>l.grammar).map(l=>[l.token,l.grammar])).toEqual([['Is gift wrapping included','수동태']])
 expect(at('Is she wrapping a gift?','Is she wrapping')?.grammar).toBe('현재진행형')
 expect(at('How do the two stories differ?','do the two stories differ')?.grammar).toBe('일반동사 의문문')
 expect(at('We learned ten irregular verbs today.','learned')?.item.ko).toBe('배우다')
 expect(at('How do I turn down the brightness?','turn down')?.item.ko).toBe('낮추다')
 expect(at('Did you turn down the invitation?','turn down')?.item.ko).toBe('거절하다')
 const duration='Can I deactivate my account for a month?'
 expect(at(duration,'account')?.item.ko).toBe('계정')
 expect(at(duration,'for')?.usage?.gloss).toBe('~ 동안')
 expect(at('Fees account for half the cost.','account for')?.item.ko).toBe('차지하다')
 expect(at('Look for costs that account for the difference.','account for')?.item.ko).toBe('설명하다')
 const email=read('Your email went straight to my spam folder.')
 expect(email.notes).toContainEqual({short:'went straight',long:'곧바로 들어갔다'})
 expect(email.links.some(l=>l.item.ko==='직진하다')).toBe(false)
 expect(at('We went straight to the station.','went straight')?.item.ko).toBe('직진하다')
 expect(read('One of my laces came undone.').notes).toContainEqual({short:'came undone',long:'풀렸다'})
 expect(read('The library is under construction.').notes).toContainEqual({short:'under construction',long:'공사 중인'})
 for(const [en,ipa] of [['handout','ˈhænd.aʊt'],['initial','ɪˈnɪʃəl'],['arena','əˈɹinə'],['insert','ɪnˈsɝt'],['compact','kəmˈpækt'],['reusable','ˌɹiˈjuzəbəl']]){
  expect(word(en).ipa,en).toBe(ipa)
 }
})
it('distinguishes descriptions, classroom terms, names for food and movement in A2 examples',()=>{
 const read=(en:string)=>sentenceReading(word('apple'),en)
 const at=(en:string,token:string)=>read(en).links.find(l=>l.token===token)
 const feeling='That loud noise was frightening.'
 expect(read(feeling).links.some(l=>l.grammar)).toBe(false)
 expect(at(feeling,'frightening')?.item.ko).toBe('무서운')
 expect(at('That noise was frightening me.','was frightening')?.grammar).toBe('과거진행형')
 expect(at('Is the noise frightening you?','Is the noise frightening')?.grammar).toBe('현재진행형')
 expect(at('He learned to swim in his thirties.','learned')?.item.ko).toBe('배우다')
 expect(at('My neighbor is in his late eighties.','late')?.usage?.gloss).toBe('후반')
 expect(at('He is late.','late')?.usage?.gloss).not.toBe('후반')
 expect(at('I left my glasses on the nightstand.','glasses')?.item.ko).toBe('안경')
 expect(at('The recipe calls for one ounce of butter.','butter')?.item.ko).toBe('버터')
 expect(at('Hold on to the railing as you go down.','go down')?.usage?.gloss).toBe('내려가다')
 expect(at('The prices go down.','go down')?.item.ko).toBe('떨어지다')
 expect(at('Her dog has a blue collar with a name tag.','tag')?.item.ko).toBe('이름표')
 for(const [en,short,long] of [
  ["There's a paper jam in the photocopier.",'paper jam','종이 걸림'],
  ['I use soy milk in my coffee.','soy milk','두유'],
  ['The kitchen was spotless when we moved in.','moved in','이사 왔다'],
  ['The recipe calls for one ounce of butter.','calls for','필요로 하다'],
  ["We're almost out of laundry detergent.",'out of','~이 다 떨어진']
 ])expect(read(en).notes,en).toContainEqual({short,long})
 expect(at('She spread apricot jam on her toast.','jam')?.item.ko).toBe('잼')
 for(const en of ['bouquet','hop']){
  const item=word(en)
  const {links}=sentenceReading(item,item.example!)
  expect(links.every(l=>l.item.grade<=item.grade)).toBe(true)
 }
})
it('respects the object of a preposition, a photo date, and a longer passive subject in A2',()=>{
 const read=(en:string)=>sentenceReading(word('apple'),en)
 const rap=read('My brother listens to rap on the bus.')
 expect(rap.links.some(l=>l.grammar==='부정사')).toBe(false)
 expect(rap.links.find(l=>l.token==='rap')?.item.ko).toBe('랩')
 expect(read('They want to rap.').links.find(l=>l.token==='to rap')?.grammar).toBe('부정사')
 const photo=read('This photo was taken on my sixteenth birthday.')
 expect(photo.links.find(l=>l.token==='was taken')?.grammar).toBe('수동태')
 expect(photo.links.find(l=>l.token==='taken')?.usage?.gloss).toBe('찍히다')
 expect(photo.links.find(l=>l.token==='on')?.usage?.gloss).toBe('~에')
 expect(photo.links.some(l=>l.item.en==='take on')).toBe(false)
 for(const en of ['We can take on the project.','He has taken on a new job.']){
  expect(read(en).links.find(l=>l.item.en==='take on')?.item.ko,en).toBe('맡다')
 }
 const go=read('He goes to work on a motorbike.')
 expect(go.links.some(l=>l.grammar==='부정사')).toBe(false)
 expect(go.links.find(l=>l.token==='work')?.item.ko).toBe('직장')
 expect(read('He goes to work on a project.').links.find(l=>l.token==='to work')?.grammar).toBe('부정사')
 expect(read('Are the drinks in the minibar included?').links.find(l=>l.grammar==='수동태')?.token).toBe('Are the drinks in the minibar included')
 expect(read('Are the drinks in the minibar cold?').links.some(l=>l.grammar==='수동태')).toBe(false)
 for(const [en,short,long] of [
  ["I'd like a bowl of udon with some green onions.",'green onions','파, 쪽파'],
  ['We use kelp to make soup stock.','soup stock','육수'],
  ['We got a room thanks to a last-minute cancellation.','thanks to','~ 덕분에'],
  ["We're almost out of petrol.",'out of','~이 다 떨어진']
 ])expect(read(en).notes,en).toContainEqual({short,long})
 expect(read('Two aircraft are waiting to take off.').links.find(l=>l.token==='take off')?.item.ko).toBe('이륙하다')
})

it('checks A2 ordinals and historical gymnasium questions without confusing heteronyms',()=>{
 const gym=word('gymnasium')
 const q=question(gym,'meaning',baseItems)
 expect(q.edition).toBe(1)
 expect(check(gym,q,'강당')).toBe('wrong')
 expect(check(gym,q,'학교 체육관')).toBe('correct')
 const older={...q,edition:undefined}
 expect(check(askedItem(gym,older),older,'강당')).toBe('correct')
 for(const [i,n] of ['thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth','nineteenth','twentieth','thirtieth'].entries()){
  const item=word(n)
  const number=String(n==='thirtieth'?30:i+13)
  const asked=question(item,'meaning',baseItems)
  for(const suffix of ['번째','일'])expect(check(item,asked,number+suffix),n+suffix).toBe('correct')
  expect(check(item,asked,number),n).toBe('wrong')
  expect(check(item,asked,String(Number(number)+1)+'일'),n).toBe('wrong')
 }
 expect(inSense(word('bow'),'인사').ipa).toBe('baʊ')
 expect(inSense(word('bow'),'활').ipa).toBe('boʊ')
})
it('pairs the 80 A1 and A2 menu names with same-grade orders and reads every alternative as a request',()=>{
 const patterns=(name:string)=>entries.filter(i=>i.pattern===name&&i.grade<=2)
 const notes=patterns('order-phrase')
 expect(notes).toHaveLength(80)
 for(const item of notes){
  const sample=units.get('drill:order-please:'+item.slot+'|')!
  expect([item.grade,item.example,item.exampleKo],item.id).toEqual([sample.grade,sample.en,sample.ko])
  const example=sentenceReading(item,item.example!)
  expect(example.links.some(l=>l.ambiguous),item.en).toBe(false)
  expect(example.links.find(l=>l.token==='please')?.usage?.gloss).toBe('~ 주세요')
 }
 const orders=patterns('menu-to-go')
 expect(orders).toHaveLength(80)
 for(const item of orders){
  expect(item.alt).toHaveLength(2)
  for(const links of [wordLinks(item),...item.alt!.map(en=>sentenceReading(item,en).links)]){
   const verb=links.find(l=>l.token==='get'||l.token==='have')
   expect(verb,item.id).toMatchObject({ambiguous:false,item:{ko:'주문하다'}})
   expect(links.some(l=>l.item.en.endsWith('to go')&&!l.grammar)).toBe(true)
  }
 }
 const unrelated=sentenceReading(orders[0],'Can I have some time to think?')
 expect(unrelated.links.find(l=>l.token==='have')).not.toMatchObject({ambiguous:false,item:{ko:'주문하다'}})
 expect(patterns('menu-offer').every(i=>i.grammar==='권유 표현')).toBe(true)
 for(const item of patterns('order-instead')){
  expect(sentenceReading(item,item.alt![0]).links.find(l=>l.token==='get')?.item.ko).toBe('주문하다')
 }
 for(const item of patterns('order-late'))expect(wordLinks(item).find(l=>l.token==='if')?.item.ko).toBe('~인지')
 for(const item of patterns('order-another'))expect(wordLinks(item).find(l=>l.token==='If')?.usage).toBeUndefined()
})
it('keeps the old A2 chores and ordering answers separate from later corrections',()=>{
 const drill=(id:string)=>units.get('drill:'+id+'|')!
 const hall=drill('chores-finish:hall')
 const current=question(hall,'meaning',baseItems)
 expect(hall.ko).toBe('방금 복도를 다 쓸었어요.')
 expect(askedItem(hall,{...current,edition:undefined}).ko).toBe('방금 복도를 쓰는 걸 마쳤어요.')
 const order=drill('order-for-friend:dumplings')
 const now=question(order,'order',baseItems)
 expect(order.en).toBe('I ordered a serving of steamed dumplings for my friend.')
 expect(askedItem(order,{...now,edition:undefined}).en).toBe('I ordered an order of steamed dumplings for my friend.')
 expect(wordLinks(drill('chores-while:fridge')).find(l=>l.token==='walk')?.usage?.gloss).toBe('산책시키다')
 expect(wordLinks(drill('menu-while:veggie-wrap')).some(l=>l.item.ko==='포장하다')).toBe(false)
 expect(wordLinks(drill('menu-while:veggie-wrap')).find(l=>l.token==='others')?.usage?.gloss).toBe('다른 사람들')
})
it('pairs near with matching plans and preserves the noun and verb in each A2 directions answer',()=>{
 const patterns=(name:string)=>entries.filter(i=>i.pattern===name&&i.grade<=2)
 const near=patterns('way-near')
 expect(near).toHaveLength(74)
 for(const cue of near){
  const meeting=units.get('drill:way-meet:'+cue.slot+'|')!
  expect([cue.grade,cue.example,cue.exampleKo],cue.id).toEqual([meeting.grade,meeting.en,meeting.ko])
  const read=sentenceReading(cue,cue.example!)
  expect(read.links.some(l=>l.ambiguous)).toBe(false)
 }
 for(const item of [...patterns('way-arrive'),...patterns('way-lost')]){
  const original=wordLinks(item)
  const alternate=sentenceReading(item,item.alt![0]).links
  for(const links of [original,alternate]){
   expect(links.find(l=>l.token==='get'),item.en).toMatchObject({ambiguous:false,item:{ko:'도착하다'}})
  }
  if(item.pattern==='way-arrive'){
   expect(original.find(l=>l.token==='Text')?.item.ko).toBe('문자를 보내다')
   expect(alternate.find(l=>l.token==='text')?.item.ko).toBe('문자 메시지')
  }
 }
 const read=(en:string)=>sentenceReading(word('apple'),en)
 expect(read('Meet me at the concert hall.').notes).toContainEqual({short:'concert hall',long:'공연장'})
 expect(read('The hardware store is open.').notes).toContainEqual({short:'hardware store',long:'철물점'})
 expect(read('We walked back from the park.').notes).toContainEqual({short:'walked back',long:'걸어 돌아왔다'})
 expect(read('Turn left just before you reach the bus terminal.').links.find(l=>l.token==='left')?.usage?.gloss).toBe('왼쪽으로')
 expect(read('Please mark the starting point on the map.').links.find(l=>l.token==='on')?.usage?.gloss).toBe('~에')
 expect(read('Find this road on the map.').links.find(l=>l.token==='on')?.usage?.gloss).toBe('~에서')
})
it('includes store in the subject of A2 opening hours while retaining the verb store elsewhere',()=>{
 const hours=entries.filter(i=>i.pattern==='venue-hours'&&i.grade===2)
 expect(hours).toHaveLength(53)
 for(const item of hours){
  const links=wordLinks(item)
  expect(links.find(l=>l.grammar==='일반동사 의문문')?.token,item.id).toBe(item.en.slice('What time '.length,-' today?'.length))
  expect(links.find(l=>l.token==='close')?.item.ko).toBe('닫다')
 }
 for(const [en,span] of [
  ['Does this device store files?','Does this device store'],
  ['Does the grocery store open early?','Does the grocery store open'],
  ['What time does the department store close?','does the department store close'],
 ])expect(sentenceReading(word('apple'),en).links.find(l=>l.grammar==='일반동사 의문문')?.token,en).toBe(span)
 const sunday=units.get('drill:venue-sunday:city-hardware|')!
 expect(sunday.grammar).toBe('의문사 없는 간접의문문')
 expect(wordLinks(sunday).find(l=>l.token==='if')?.item.ko).toBe('~인지')
 const closed=units.get('drill:venue-closed:city-arts|')!
 expect(closed.ko).toBe('어제는 미술관이 문을 열지 않았어요.')
 expect(askedItem(closed,{...question(closed,'meaning',baseItems),edition:undefined}).ko).toBe('어제는 미술관이 문을 닫았어요.')
})
it('accepts reviewed regional spellings in A2 directions without rewriting unrelated possessives',()=>{
 const market=units.get('drill:way-toward:city-farmers|')!
 const q=question(market,'spelling',baseItems)
 for(const answer of ["toward the farmers' market","towards the farmer’s market",'towards the farmers market']){
  expect(check(market,q,answer)).toBe('correct')
  expect(check(market,q,answer,true)).toBe('wrong')
 }
 expect(check(market,q,'toward the farmer market')).toBe('wrong')
 expect(check({...market,en:"toward the farmer's house"},q,'toward the farmers house')).toBe('wrong')
 const gallery=units.get('drill:way-near:city-sports-center|')!
 expect(check(gallery,question(gallery,'spelling',baseItems),'near the fitness centre')).toBe('correct')
})
it('matches verbs and objects in all 304 A2 completion questions and their approved answers',()=>{
 const done=entries.filter(i=>i.grade===2&&['task-already','task-done'].includes(i.pattern??''))
 expect(done).toHaveLength(304)
 for(const item of done){
  const alternate=item.alt![0]
  const first=wordLinks(item),other=sentenceReading(item,alternate).links
  const meaning=(links:typeof first)=>links.filter(l=>!l.grammar&&l.item.en!=='I').map(l=>[l.item.id,l.item.ko,l.usage?.gloss])
  expect(other.filter(l=>l.ambiguous).map(l=>l.token),item.id).toEqual([])
  expect(meaning(other),item.id).toEqual(meaning(first))
  const q=question(item,'write',baseItems)
  expect(check(item,q,alternate),item.id).toBe('correct')
  if(item.pattern==='task-done'){
   expect(item.ko,item.en).toMatch(/^이제 \S/)
   expect(other.find(l=>l.token==='yet')?.usage?.gloss).toBe('이제, 지금쯤')
   expect(first.find(l=>l.grammar)?.grammar).toBe('일반동사 의문문')
   expect(other.find(l=>l.grammar)?.grammar).toBe('현재완료')
  }
 }
 for(const i of entries.filter(i=>i.pattern==='office-anyone'&&i.grade===2))expect(i.ko,i.en).toMatch(/^혹시 \S/)
 const save=units.get('drill:task-already:doc-save|')!
 expect(sentenceReading(save,'I already saved some money.').links.some(l=>!l.ambiguous&&l.item.ko==='저장하다')).toBe(false)
 expect(check(save,question(save,'write',baseItems),'I already deleted the file.')).toBe('self')
 expect(check(save,question(save,'dictate',baseItems),'I already deleted the file.')).toBe('wrong')
 expect(sentenceReading(save,'Can you hum the tune for me?').notes.some(n=>n.long==='저 대신')).toBe(false)
})
it('preserves earlier A2 instructions and explains the action in the classroom and office',()=>{
 const drill=(name:string)=>units.get('drill:'+name+'|')!
 const issued=drill('task-now:study-puzzle')
 expect(issued.ko).toBe('지금 수학 문제를 푸세요.')
 expect(askedItem(issued,{...question(issued,'write',baseItems),edition:undefined}).ko).toBe('지금 수학 문제를 풀어요.')
 const slides=drill('task-done:study-slides')
 const other=sentenceReading(slides,slides.alt![0])
 expect(other.notes).toContainEqual({short:'slides',long:'발표용 슬라이드'})
 expect(other.links.some(l=>l.item.en==='slide')).toBe(false)
 expect(sentenceReading(slides,'The car slides on the ice.').notes.some(n=>n.long.includes('발표'))).toBe(false)
 const by=drill('office-by:work-notes')
 expect(wordLinks(by).find(l=>l.item.en==='type up')?.item.ko).toBe('문서로 정리하다')
 expect(wordLinks(by).some(l=>l.item.en==='up')).toBe(false)
 const request=sentenceReading(by,by.alt![0])
 expect(request.links.find(l=>l.token==='Could')?.item.ko).toBe('해 주시겠어요')
 expect(request.notes).toContainEqual({short:'by noon',long:'정오까지'})
 expect(wordLinks(drill('task-now:doc-sort')).find(l=>l.token==='by')?.usage?.gloss).toBe('~순으로')
 const quiz=drill('task-already:study-quiz')
 expect(sentenceReading(quiz,quiz.alt![0]).notes).toContainEqual({short:'took',long:'퀴즈를 풀다'})
 expect(wordLinks(drill('task-need:device-wifi')).find(l=>l.token==='need')?.usage?.gloss).toBe('~해야 하다')
 expect(drill('task-volunteer:doc-copy').grammar).toBe('도움 제안')
 expect(drill('help-learn:device-qr').grammar).toBe('의문사와 to부정사')
})
it('keeps the person experiencing an emotion distinct from what caused it',()=>{
 const drill=(key:string)=>units.get('drill:'+key+'|')!
 for(const [slot,ko] of [
  ['feel-disappointed','네가 실망한 줄 알았어.'],['feel-bored','네가 지루해하는 줄 알았어.'],
  ['feel-scared','네가 겁을 먹은 줄 알았어.'],['feel-worried','네가 걱정하는 줄 알았어.']
 ])expect(drill('mood-guess:'+slot).ko).toBe(ko)
 const item=drill('mood-guess:feel-disappointed')
 expect(askedItem(item,{...question(item,'write',baseItems),edition:undefined}).ko).toBe('네가 실망스러운 줄 알았어.')
 const made=drill('mood-makes:feel-hopeful')
 expect(made.grammar).toBe('사역동사 make')
 expect(wordLinks(made).find(l=>l.token==='made')?.usage?.gloss).toBe('~하게 하다')
 expect(wordLinks(drill('mood-good:feel-happy')).find(l=>l.token==='It')?.usage?.gloss).toBe('뒤의 행동을 대신하는 주어')
 expect(wordLinks(drill('mood-state:feel-lost')).find(l=>l.token==='lost')?.item.ko).toBe('막막한')
})
it('explains the next few days as a duration and still lets the learner save shade',()=>{
 const days=entries.filter(i=>i.pattern==='day-report'&&i.grade===2)
 expect(days).toHaveLength(22)
 for(const i of days){
  expect(sentenceReading(i,i.en).notes).toContainEqual({short:'for the next few days',long:'앞으로 며칠 동안'})
  expect(wordLinks(i).some(l=>l.item.en==='few'||l.item.en==='for')).toBe(false)
 }
 const drill=(key:string)=>units.get('drill:'+key+'|')!
 const original=drill('day-week:weather-dry')
 expect(wordLinks(original).find(l=>l.item.en==='it')?.usage?.gloss).toBe('날씨를 나타내는 주어')
 const forecast=drill('day-forecast:weather-dry')
 expect(forecast.grammar).toBe('부정사')
 expect(wordLinks(forecast).find(l=>l.item.en==='it')?.usage?.gloss).toBe('날씨를 나타내는 말')
 const links=wordLinks(drill('day-shade:weather-hot'))
 expect(links.find(l=>l.token==='in')?.usage?.gloss).toBe('~에')
 expect(links.find(l=>l.token==='shade')?.item.ko).toBe('그늘')
 expect(drill('day-repeat:weather-storm').ko).toBe('이번 주 내내 폭풍우가 쳤어요.')
})
it('preserves each activity and its object in all 104 A2 Have you ever answers',()=>{
 const items=entries.filter(i=>i.grade===2&&i.pattern==='play-once')
 expect(items).toHaveLength(104)
 for(const item of items){
  const alternate=item.alt![0]
  const other=sentenceReading(item,alternate)
  const meanings=(links:ReturnType<typeof wordLinks>)=>links.filter(l=>!l.grammar&&l.item.en!=='ever').map(l=>[l.item.id,l.item.ko,l.usage?.gloss])
  expect(other.links.filter(l=>l.ambiguous).map(l=>l.token),item.id).toEqual([])
  expect(meanings(other.links),item.id).toEqual(meanings(wordLinks(item)))
  expect(check(item,question(item,'write',baseItems),alternate,true)).toBe('correct')
 }
 const drill=(key:string)=>units.get('drill:'+key+'|')!
 for(const [slot,meaning] of [['art-paint','그림'],['art-camera','사진']]){
  const item=drill('play-once:'+slot)
  expect(sentenceReading(item,item.alt![0]).links.find(l=>l.token==='pictures')?.item.ko).toBe(meaning)
 }
 const go=drill('play-once:game-go')
 const game=sentenceReading(go,go.alt![0])
 expect(game.notes).toContainEqual({short:'Go',long:'바둑'})
 expect(game.links.some(l=>l.item.en==='go')).toBe(false)
 expect(sentenceReading(go,'Go and play outside.').notes.some(n=>n.long==='바둑')).toBe(false)
 const forest=drill('play-try:land-forest')
 for(const en of [forest.en,...forest.alt!]){
  expect(sentenceReading(forest,en).links.find(l=>l.token==='woods')?.item.ko).toBe('숲')
 }
 expect(wordLinks(drill('play-phrase:land-herbs')).find(l=>l.token==='grow')?.usage?.gloss).toBe('키우다')
})
it('keeps the old restaurant question with its own grammar and checks corrected conjugation in new sessions',()=>{
 const item=units.get('drill:play-once:game-try|')!
 const q=question(item,'write',baseItems)
 expect(item).toMatchObject({en:'Have you ever tried new restaurants?',ko:'새로운 식당에 가 본 적 있어요?',grammar:'경험을 묻는 현재완료'})
 expect(item.tip).toContain('과거분사 tried')
 expect(check(item,q,'Have you tried new restaurants?',true)).toBe('correct')
 const old={...q,edition:undefined}
 const s=begin('교정 전 식당 질문',[old])
 const reopened=verify(JSON.parse(JSON.stringify(setSession(initialProfile(),s))),lookup)
 const previous=askedItem(item,reopened.sessions[s.id].queue[0])
 expect(previous).toMatchObject({en:'Have you tried trying new restaurants?',grammar:'동명사'})
 expect(check(previous,old,previous.alt![0],true)).toBe('correct')
 expect(check(item,q,previous.en,true)).not.toBe('correct')
 expect(wordLinks(item).find(l=>l.token==='tried')?.usage?.gloss).toBe('가 보다')
 const siblings=entries.filter(i=>i.grade===2&&i.slot==='game-try')
 expect(siblings.filter(i=>/tried trying|try to try|restaurants after dinner/i.test(i.en))).toEqual([])
 expect(siblings.filter(i=>/봐 본|사람 아는 분/.test(i.ko))).toEqual([])
})
it('shows the recipient and the person being introduced in all 42 A2 workplace requests',()=>{
 const people=entries.filter(i=>i.pattern==='people-ask'&&i.grade===2)
 expect(people).toHaveLength(42)
 for(const item of people){
  expect(item.ko).toMatch(/^저를 .+ 한 분께 소개해 주실 수 있나요\?$/)
  expect(item.grammar).toBe('정중한 부탁')
  const links=wordLinks(item)
  expect(links.find(l=>l.token==='me')?.usage?.gloss).toBe('저를')
  expect(links.find(l=>l.token==='to')?.usage?.gloss).toBe('~에게')
 }
 const drill=(key:string)=>units.get('drill:'+key+'|')!
 const intro=drill('people-ask:role-accountant')
 expect(askedItem(intro,{...question(intro,'write',baseItems),edition:undefined}).ko).toBe('회계사 한 분을 소개해 주실 수 있나요?')
 const train=drill('people-train:role-teacher')
 expect(wordLinks(train).find(l=>l.token==='on')?.usage?.gloss).toBe('~에서')
 const age=drill('people-twenty:role-doctor')
 expect(sentenceReading(age,age.alt![0]).notes).toContainEqual({short:'at the age of thirty',long:'서른 살에'})
})
it('preserves topic and occupation readings in full forms and alternative expressions',()=>{
 const examples=entries.filter(i=>i.grade===2&&i.pattern&&['people-reading','debate-subject','debate-suggest'].includes(i.pattern))
 expect(examples).toHaveLength(56)
 for(const item of examples){
  const read=sentenceReading(item,item.alt![0])
  expect(read.links.filter(l=>l.ambiguous).map(l=>l.token),item.id).toEqual([])
  expect(read.links.find(l=>l.token==='about')?.item.ko).toBe('관하여')
  if(item.pattern==='people-reading')expect(read.links.find(l=>l.token==='reading')?.item.ko).toBe('읽다')
  if(item.slot==='role-mail'){
   expect(read.notes).toContainEqual({short:'mail carrier',long:'우편 집배원'})
   expect(read.links.some(l=>l.item.ko==='운송 업체')).toBe(false)
  }
 }
 const water=units.get('drill:debate-matters:clean-water|')!
 expect(water.ko).toBe('깨끗한 물을 쓸 수 있는 환경은 중요해요.')
 expect(sentenceReading(water,water.en).notes).toContainEqual({short:'Access to',long:'~을 이용할 수 있는 여건'})
 const debate=units.get('drill:debate-last:school-safety|')!
 expect(sentenceReading(debate,debate.en).notes).toContainEqual({short:'over lunch',long:'점심을 먹으면서'})
})
it('keeps the noun in a product name distinct from a verb in a question',()=>{
 const drill=(id:string)=>units.get('drill:'+id+'|')!
 for(const product of ['shop-pan','shop-washer']){
  const price=drill('shop-price:'+product)
  const sale=drill('shop-sale:'+product)
  for(const item of [price,sale])expect(wordLinks(item).some(v=>v.grammar==='현재진행형'),item.en).toBe(false)
  expect(sentenceReading(price,price.alt![0]).links.find(v=>v.grammar)?.token).toMatch(/^does this .+ cost$/)
 }
 const pan=drill('shop-price:shop-pan')
 expect(sentenceReading(pan,pan.en).notes).toContainEqual({short:'frying pan',long:'프라이팬'})
 expect(wordLinks(pan).some(v=>v.item.en==='fry')).toBe(false)
 for(const text of ['Is she washing the dishes?','Is the chef frying an egg?','Is this washing machine running?']){
  expect(sentenceReading(pan,text).links.find(v=>v.grammar)?.grammar,text).toBe('현재진행형')
 }
 const manuals=entries.filter(i=>i.pattern==='shop-manual'&&i.grade===2)
 expect(manuals).toHaveLength(19)
 for(const item of manuals){
  expect(wordLinks(item).find(l=>l.grammar)?.token).toMatch(/^Does this .+ come$/)
  expect(sentenceReading(item,item.en).notes).toContainEqual({short:'come with',long:'~이 함께 제공되다'})
 }
 const old=drill('shop-opinion:shop-cardigan')
 expect(old.ko).toBe('이 카디건에 대해 어떻게 생각해요?')
 expect(askedItem(old,{...question(old,'write',baseItems),edition:undefined}).ko).toBe('이 카디건은 어때 보여요?')
})

it('retains shopping senses in all A2 alternatives and reads try on as a unit',()=>{
 const items=entries.filter(i=>i.grade===2&&i.pattern?.startsWith('shop-'))
 expect(items).toHaveLength(1231)
 for(const item of items){
  for(const links of [wordLinks(item),...(item.alt??[]).map(s=>sentenceReading(item,s).links)]){
   expect(links.filter(l=>l.ambiguous).map(l=>l.token),item.id).toEqual([])
   expect(links.find(l=>l.item.en==='this')?.usage?.gloss,item.en).toBe('이')
   if(['shop-color','shop-size'].includes(item.pattern!)){
    expect(links.find(l=>l.item.en==='have')?.item.ko).toBe('취급하다')
    expect(links.find(l=>l.item.en==='in')?.usage?.gloss).toBe('~으로')
   }
   if(item.pattern==='shop-wrap')expect(links.find(l=>l.item.en==='could')?.item.ko).toBe('해 주시겠어요')
   if(item.pattern==='shop-scratch')expect(links.find(l=>l.grammar)?.token).toBe('was damaged')
   if(['shop-head','shop-wear','shop-try'].includes(item.pattern!)){
    const link=links.find(l=>l.item.en==='try on')!
    expect(link.usage?.gloss??link.item.ko).toBe(item.pattern==='shop-head'?'써 보다':item.pattern==='shop-wear'?'착용해 보다':'입어 보다')
    expect(links.some(l=>l.item.en==='on'||l.item.en==='try')).toBe(false)
   }
  }
 }
})
it('keeps the action, the object and the type of clause in B1 work and study questions',()=>{
 const tasks=entries.filter(i=>i.grade===3&&i.pattern?.startsWith('task-'))
 expect(tasks).toHaveLength(1964)
 const failures:string[]=[]
 for(const i of tasks){
  const links=wordLinks(i)
  const others=[i.example,...i.alt??[]].flatMap(en=>en?[sentenceReading(i,en).links]:[])
  if([links,...others].some(ls=>ls.some(l=>l.ambiguous)))failures.push(i.id+' 다의어')
  if(i.pattern==='task-forgot'){
   if(others[0].find(l=>l.token==='if')?.usage?.gloss!=='~했는지')failures.push(i.id+' if')
   const reading=(ls:typeof links)=>ls.filter(l=>!l.grammar&&!/^(I|remember|whether|if|or|not)$/.test(l.token)).map(l=>[l.token,l.item.ko,l.usage?.gloss])
   if(JSON.stringify(reading(links))!==JSON.stringify(reading(others[0])))failures.push(i.id+' 대체 답안')
  }
  if(i.pattern==='task-mind'&&others[0].find(l=>l.token==='Could')?.item.ko!=='해 주시겠어요')failures.push(i.id+' Could')
  if(i.pattern==='task-clear'&&(i.grammar!=='시간 부사절'||!links.some(l=>l.grammar==='현재완료')||links.some(l=>l.token==='on'&&l.item.ko==='위에')))failures.push(i.id+' 시간절')
  if(i.pattern==='task-must'&&links.some(l=>l.item.en==='suppose'))failures.push(i.id+' supposed')
 }
 expect(failures.slice(0,12)).toEqual([])
 const task=(id:string)=>units.get('drill:task-'+id+'|')!
 expect(wordLinks(task('mind:device-alert')).find(v=>v.token==='alarm')?.usage?.gloss).toBe('알람')
 for(const [id,short,long] of [['mind:work-minutes','meeting minutes','회의록'],['mind:work-sales','price quote','견적서'],['clear:work-sales','move on to','~로 넘어가다']]){
  const i=task(id)
  expect(sentenceReading(i,i.en).notes).toContainEqual({short,long})
 }
 const payment=task('early:work-pay')
 expect(payment.ko).toContain('결제 내역')
 expect(payment.literal).toContain('결제 내역')
 const old=askedItem(payment,{...question(payment,'write',baseItems),edition:undefined})
 expect(old.ko).toContain('입금 내역')
 expect(old.literal).toContain('입금 내역')
 for(const [id,ipa] of [['check:study-page','/rɛd/'],['already:work-edit','/ˈpruːfrɛd/']]){
  expect(wordLinks(task(id)).some(v=>v.usage?.gloss.includes(ipa))).toBe(true)
 }
 expect(wordLinks(task('must:study-page')).find(v=>v.token==='read')?.usage).toBeUndefined()
})
it('reads B1 deadlines, class instructions and office requests in their own contexts',()=>{
 const items=entries.filter(i=>i.grade===3&&/^(help|digital|device|class|campus|office)-/.test(i.pattern??''))
 expect(items).toHaveLength(1207)
 for(const item of items){
  const links=wordLinks(item)
  for(const row of [links,...(item.alt??[]).map(en=>sentenceReading(item,en).links)]){
   expect(row.filter(l=>l.ambiguous).map(l=>l.token),item.id).toEqual([])
  }
  if(item.pattern==='class-assign'){
   expect(links.find(l=>l.token==='by')?.usage?.gloss).toBe('~까지')
   expect(links.find(l=>l.token==='so')?.usage?.gloss).toBe('그래서')
  }
  if(item.pattern==='class-study')expect(sentenceReading(item,item.en).notes).toContainEqual({short:'fresh in our minds',long:'기억에 생생한'})
  if(item.pattern==='office-free')expect(sentenceReading(item,item.en).notes).toContainEqual({short:'let me know',long:'제게 알려 주다'})
  if(item.slot==='work-pay')expect([item.ko,item.literal].join(' ')).not.toContain('입금 내역')
  if(item.pattern==='help-stuck')expect(item.ko).not.toContain('려고 해 보고')
  if(item.pattern==='office-by'){
   expect(item.ko).toMatch(/주실 수 있나요\?$/)
   expect(askedItem(item,{...question(item,'write',baseItems),edition:undefined}).ko).toMatch(/수 있어요\?$/)
  }
 }
 expect(sentenceReading(word('apple'),'She stood by the window.').links.find(l=>l.token==='by')?.item.ko).toBe('옆에')
})
it('applies the mobile phone cue to the device, not the phone number being entered',()=>{
 const mobile=units.get('drill:digital-phone:doc-save|')!
 const number=units.get('drill:digital-phone:device-number|')!
 expect(wordLinks(mobile).find(l=>l.token==='phone')?.usage?.gloss).toBe('휴대폰')
 expect(wordLinks(number).find(l=>l.token==='phone')?.usage).toBeUndefined()
 expect(number.en).toContain('phone number on this device')
})
it('uses one serving per order, retains the original answer and reads shared checks as bills',()=>{
 const items=entries.filter(i=>i.grade===3&&/^(order|menu|way|venue|visit|store|spot)-/.test(i.pattern??''))
 expect(items).toHaveLength(1316)
 const corrected=items.filter(i=>i.en.includes('a serving of')&&i.pattern!=='order-told')
 expect(corrected).toHaveLength(12)
 for(const item of corrected){
  const q=question(item,'write',baseItems)
  const old={...q,edition:undefined}
  const original=askedItem(item,old)
  expect(original.en).toMatch(/order(?:ed|ing) an order of/)
  expect(check(original,old,original.en,true)).toBe('correct')
  expect(check(item,q,original.en,true)).not.toBe('correct')
  expect(wordLinks(item).find(l=>l.token==='serving')?.item.ko).toBe('일 인분')
 }
 for(const i of items){
  const links=wordLinks(i)
  for(const row of [links,...[i.example,...i.alt??[]].flatMap(en=>en?[sentenceReading(i,en).links]:[])]){
   expect(row.filter(l=>l.ambiguous).map(l=>l.token),i.id).toEqual([])
  }
  if(i.pattern==='menu-split'){
   expect(links.find(l=>l.token==='hers')?.usage?.gloss).toBe('그분의 계산서')
   expect(links.find(l=>l.token==='check')?.item.ko).toBe('계산서')
  }
  if(i.pattern==='visit-trade')expect(links.find(l=>l.token==='on our own')?.usage?.gloss).toBe('우리끼리')
  if(i.pattern==='way-directions-note')expect(links.find(l=>l.token==='directions')?.usage?.gloss).toBe('길 안내')
  if(i.pattern==='way-directions')expect(sentenceReading(i,i.en).notes).toContainEqual({short:'walked up to',long:'~에게 다가왔다'})
  if(i.pattern==='store-hold')expect(i.ko).toContain('따로 빼')
 }
})
it('retains all 51 emotion readings when expanding contractions, including tense and down',()=>{
 const emotions=entries.filter(i=>i.pattern==='mood-never'&&i.grade===3)
 expect(emotions).toHaveLength(51)
 for(const i of emotions){
  const links=wordLinks(i)
  const full=sentenceReading(i,i.alt![0]).links
  const word=i.en.slice("I've never felt this ".length,-1)
  const target=links.find(l=>l.token===word)
  expect(target?.ambiguous,word).toBe(false)
  expect(full.find(l=>l.token===word),word).toMatchObject({ambiguous:false,item:{id:target!.item.id,ko:target!.item.ko}})
  for(const l of [links,full])expect(l.find(v=>v.token==='this')?.usage?.gloss).toBe('이렇게까지')
 }
 const tense=units.get('drill:mood-never:feel-tense|')!
 expect(sentenceReading(tense,tense.alt![0]).links.find(l=>l.token==='tense')?.item.ko).toBe('긴장한')
 expect(sentenceReading(tense,'The past tense is useful.').links.find(l=>l.token==='tense')?.item.ko).toBe('시제')
})
it('explains an earlier forecast separately from plans, and keeps former Korean prompts recoverable',()=>{
 const items=entries.filter(i=>i.grade===3&&/^(mood|day)-/.test(i.pattern??''))
 expect(items).toHaveLength(942)
 for(const i of items){
  expect(i.ko).not.toContain('놓여에요')
  if(i.pattern==='day-start'){
   const links=wordLinks(i)
   expect(links.find(l=>l.token==='was going to')?.grammar).toBe('과거 시점의 예상')
   expect(links.find(l=>l.token==='took a long break')?.usage?.gloss).toBe('오래 쉬다')
  }
  if(i.pattern==='mood-listen')expect(i.tip).toContain('make time to listen')
 }
 const ease=units.get('drill:mood-i:feel-at-ease|')!
 expect(ease.ko).toBe('저는 마음이 편해요.')
 const issued={...question(ease,'write',baseItems),edition:undefined}
 expect(askedItem(ease,issued).ko).toBe('저는 마음이 놓여에요.')
 expect(sentenceReading(ease,'I was going to walk home.').links.find(l=>l.token==='was going to')?.grammar).toBe('과거의 계획')
})
it('checks B1 hobbies including each previous watercolor prompt after a second correction',()=>{
 const items=entries.filter(i=>i.grade===3&&/^(play|sport|partner|craft|land)-/.test(i.pattern??''))
 expect(items).toHaveLength(816)
 for(const i of items){
  const links=wordLinks(i)
  expect(links.filter(v=>v.ambiguous).map(v=>v.token),i.id).toEqual([])
  if(i.pattern==='play-together'){
   const notes=sentenceReading(i,i.en).notes
   expect(notes).toContainEqual({short:'moved in',long:'이사 왔다'})
   expect(notes).toContainEqual({short:'across the street',long:'길 건너편에'})
  }
  if(i.pattern==='play-years')expect(links.find(l=>l.token==='while')?.usage?.gloss).toBe('얼마간의 시간')
  if(i.pattern==='play-regular')expect(links.find(l=>l.token==='much')?.usage?.gloss).toBe('훨씬')
  if(i.pattern==='partner-place')expect(links.find(l=>l.token==='weeks')?.usage?.gloss).toBe('몇 주')
 }
 const water=units.get('drill:play-reminder:art-watercolor|')!
 const now=question(water,'write',baseItems)
 expect(now.edition).toBe(2)
 const [first,second,latest]=[undefined,1,2].map(edition=>{
  const session=begin('수채화 판본 복원',[{...now,edition}])
  const restored=verify(JSON.parse(JSON.stringify(setSession(initialProfile(),session))),lookup)
  return askedItem(water,restored.sessions[session.id].queue[0])
 })
 expect(first.en).toContain('with watercolors with them')
 expect(second.en).toContain('with watercolors together')
 expect(second.ko).toBe(first.ko)
 expect(latest.en).toBe(second.en)
 expect(latest.ko).toContain('특히 그리워요')
 expect(sentenceReading(water,'I walked across the street.').notes.some(n=>n.long==='길 건너편에')).toBe(false)
})
it('ties B1 topics and job descriptions to the right role, recipient and alternative',()=>{
 const rows=entries.filter(i=>i.grade===3&&/^(debate|people)-/.test(i.pattern??''))
 expect(rows).toHaveLength(1386)
 for(const i of rows){
  const links=wordLinks(i)
  const readings=[links,...(i.alt??[]).map(en=>sentenceReading(i,en).links)]
  if(i.slot==='clean-water')expect(i.ko).toContain('깨끗한 물을 쓸 수 있는 환경')
  if(i.pattern==='people-ask'){
   expect(i.ko).toMatch(/^저를 .+ 한 분께 소개해 주실 수 있나요\?$/)
   expect(links.find(l=>l.token==='me')?.usage?.gloss).toBe('저를')
  }
  for(const ls of readings){
   expect(ls.filter(l=>l.ambiguous).map(l=>l.token),i.id).toEqual([])
   if(i.pattern==='debate-missing')expect(ls.find(l=>l.grammar==='수동태')?.token).toMatch(/mentioned$/)
   if(i.pattern==='debate-recommend')expect(ls.find(l=>l.token==='article')?.item.ko).toBe('기사')
   if(i.slot==='volunteer-work')expect(ls.find(l=>l.token.toLowerCase()==='volunteering')?.usage?.gloss).toBe('자원봉사')
   if(i.slot==='job-security')expect(ls.find(l=>l.token==='security')?.usage?.gloss).toBe('안정성')
   if(i.slot==='river-quality')expect(ls.find(l=>l.token.toLowerCase()==='water')?.item.ko).toBe('물')
   if(i.slot==='street-lighting')expect(ls.find(l=>l.token==='lighting')?.item.ko).toBe('조명')
  }
 }
 expect(sentenceReading(word('apple'),'It is about five dollars.').links.find(l=>l.token==='about')?.item.ko).not.toBe('관하여')
})
it('checks B1 shop and lost property prompts including particles on either side of the noun',()=>{
 const rows=entries.filter(i=>i.grade===3&&/^(shop|object)-/.test(i.pattern??''))
 expect(rows).toHaveLength(1191)
 for(const i of rows){
  const primary=wordLinks(i)
  for(const ls of [primary,...(i.alt??[]).map(en=>sentenceReading(i,en).links)]){
   expect(ls.filter(l=>l.ambiguous).map(l=>l.token),i.id).toEqual([])
   if(i.pattern==='shop-try')expect(ls.some(l=>l.item.en==='try on'&&l.item.ko==='입어 보다')).toBe(true)
   if(i.pattern==='shop-power'){
    expect(ls.some(l=>l.item.en==='turn on'&&l.item.ko==='켜다')).toBe(true)
    expect(ls.find(l=>l.token==='Can')?.usage?.gloss).toBe('~해 주실 수 있나요')
   }
  }
  const gloss=(token:string)=>primary.find(l=>l.token===token)?.usage?.gloss
  if(i.pattern==='shop-last')expect(gloss('if')).toBe('~인지')
  if(i.pattern==='shop-website'){
   expect(gloss('in person')).toBe('실제로 보면')
   expect(gloss('way')).toBe('모습')
  }
  if(i.pattern==='object-found'){
   expect(i.ko).toContain('여기저기 샅샅이')
   expect(i.literal).toContain('여기저기 샅샅이')
   expect(gloss('left')).toBe('놓아두다')
  }
  if(i.pattern==='object-assist')expect(gloss('them')).toBe('그 사람에게')
 }
 const key=lookup.get('drill:object-found:mine-key')!
 expect(askedItem(key,{...question(key,'write',baseItems),edition:undefined}).ko).toContain('온 곳을 뒤진')
 expect(sentenceReading(key,'Please come with me.').notes.some(n=>n.long==='내가 지니고')).toBe(false)
})
it('checks B1 body, symptoms, routines, and reservations with full and contracted alternatives',()=>{
 const rows=entries.filter(i=>i.grade===3&&/^(body|symptom|habit|travel|stay)-/.test(i.pattern??''))
 expect(rows).toHaveLength(1001)
 for(const i of rows){
  const main=wordLinks(i)
  const alternatives=[...i.alt??[],...i.example?[i.example]:[]].map(en=>sentenceReading(i,en).links)
  for(const ls of [main,...alternatives]){
   expect(ls.filter(l=>l.ambiguous).map(l=>l.token),i.id).toEqual([])
   if(i.slot==='habit-bike'){
    expect(ls.find(l=>l.token==='work')?.item.ko).toBe('직장')
    expect(ls.some(l=>l.token==='to work'&&l.grammar)).toBe(false)
   }
   if(i.pattern==='habit-week')expect(ls.find(l=>l.token==='trying')?.usage?.gloss).toBe('~하려고 노력하다')
  }
  if(i.pattern==='symptom-state'){
   expect(alternatives[0].filter(l=>l.grammar).map(l=>l.grammar)).toEqual(['증상 말하기'])
   expect(alternatives[0].some(l=>l.token==='got')).toBe(false)
  }
  if(i.pattern==='travel-problem'){
   expect(main.find(l=>l.token==='freezes')?.usage?.gloss).toBe('화면이 멈추다')
   expect(main.find(l=>l.token==='confirm')?.usage?.gloss).toBe('확정하다')
  }
  if(i.slot==='book-transfer')expect(i.ko).toContain('전용 차량을 이용한 공항 이동 서비스')
 }
 const bruise=lookup.get('drill:symptom-state:symptom-bruises')!
 expect(askedItem(bruise,{...question(bruise,'write',baseItems),edition:undefined}).ko).toBe('팔에 든 멍이 있어요.')
 expect(bruise.ko).toBe('팔에 멍이 들었어요.')
 expect(sentenceReading(bruise,"I've got a new armchair.").links.some(l=>l.grammar==='증상 말하기')).toBe(false)
})
it('checks every standalone B1 expression in its own sense and spoken example',()=>{
 const rows=entries.filter(i=>i.grade===3&&i.level===2&&!i.pattern)
 expect(rows).toHaveLength(73)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.tip,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const meaning=(token:string)=>ls.find(l=>l.token===token)?.item.ko
  if(i.en==='put on')expect([i.ko,meaning('class'),meaning('play')]).toEqual(['공연하다','학급','연극'])
  if(i.en==='hand down')expect(meaning('her')).toBe('그녀의')
  if(i.en==='standing ovation')expect(meaning('her')).toBe('그녀에게')
  if(i.en==='active voice')expect(meaning('writing')).toBe('쓰다')
  if(i.en==='excess baggage')expect(meaning('charge')).toBe('청구하다')
  if(i.en==='medium rare')expect([meaning('Could'),meaning('cook')]).toEqual(['해 주시겠어요','요리하다'])
 }
 expect(rows.filter(i=>i.en==='take out').map(i=>i.ko).sort()).toEqual(['대출을 받다','데리고 나가다'].sort())
})
it('checks B1 everyday sentences, illustrated descriptions, alternatives and prior translations',()=>{
 const rows=entries.filter(i=>i.grade===3&&i.level>2&&!i.pattern&&receipts.get(unitKey(i))?.batch==='3-b1-10')
 expect(rows).toHaveLength(84)
 expect(rows.filter(i=>i.picture)).toHaveLength(20)
 for(const i of rows){
  const main=wordLinks(i)
  for(const ls of [main,...(i.alt??[]).map(en=>sentenceReading(i,en).links)]){
   expect(ls.filter(l=>l.ambiguous).map(l=>l.token),i.id).toEqual([])
   if(i.id==='lesson:mood-change')expect(ls.filter(l=>l.token==='that').map(l=>l.item.ko)).toEqual(['라는 것','그'])
  }
  if(i.id==='lesson:mood-race')expect(main.find(l=>l.token==='was seeing')?.grammar).toBe('동명사')
  if(i.id==='base-i-ll-get-back-to-you-tomorrow')expect(main.find(l=>l.token==='get back')?.usage?.gloss).toBe('다시 연락하다')
 }
 const intro=lookup.get('base-i-was-worried-that-i-wouldn-t-know-anyone-at-the-event-but-a-woman-i-met-at-the-door-introduced-me-to-her-friends')!
 const q=question(intro,'write',baseItems)
 expect(q.edition).toBe(1)
 const restored=(edition:number|undefined)=>{
  const s=begin('소개 방향 복원',[{...q,edition}])
  const payload=JSON.parse(JSON.stringify(setSession(initialProfile(),s)))
  const restored=verify(verify(payload),lookup)
  return askedItem(intro,restored.sessions[s.id].queue[0])
 }
 expect(restored(undefined).ko).toContain('친구들을 소개해')
 expect(restored(1).ko).toContain('저를 자기 친구들에게 소개해')
 expect(()=>restored(2)).toThrow()
 expect(sentenceReading(intro,'I was seeing a friend that evening.').links.find(l=>l.token==='was seeing')?.grammar).toBe('과거진행형')
})
it('checks housing, meals and travel across B1 prompts and all accepted alternatives',()=>{
 const rows=entries.filter(i=>i.grade===3&&receipts.get(unitKey(i))?.batch==='3-b1-11')
 expect(rows).toHaveLength(64)
 expect(rows.flatMap(i=>i.alt??[])).toHaveLength(96)
 for(const i of rows){
  for(const ls of [wordLinks(i),...(i.alt??[]).map(en=>sentenceReading(i,en).links)]){
   expect(ls.filter(l=>l.ambiguous).map(l=>l.token),i.id).toEqual([])
   const gloss=(token:string)=>ls.find(l=>l.token===token)?.usage?.gloss??ls.find(l=>l.token===token)?.item.ko
   if(i.id==='lesson:housing-before'){
    expect([gloss('open'),gloss('close')]).toEqual(['열리다','닫히다'])
    if(ls.some(l=>l.token==='if'))expect(gloss('if')).toBe('~인지')
   }
   if(i.id==='lesson:housing-upstairs'&&ls.some(l=>l.token==='if'))expect(gloss('if')).toBe('~인지')
   if(i.id==='lesson:housing-roommate')expect(gloss('share')??gloss('split')).toBe('나누어 내다')
   if(i.id==='lesson:tour-weekend')expect(gloss('that')).toBe('그 결과')
  }
 }
 const flat=lookup.get('lesson:housing-floor-room')!
 expect(flat.ko).toContain('빌릴 수 있나요')
 expect(askedItem(flat,{...question(flat,'write',baseItems),edition:undefined}).ko).toContain('세놓으시나요')
})
it('checks B1 nouns and US pronunciation across nature, food, sports and work',()=>{
 const rows=originalB1('3-b1-12')
 expect(rows).toHaveLength(315)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='rainforest')expect(i.ipa).toBe('ˈɹeɪnˌfɔɹəst')
  if(i.en==='vegan')expect(i.ipa).toBe('ˈviɡən')
  if(i.en==='refugee')expect(i.ipa).toBe('ˌɹɛfjʊˈdʒi')
  if(i.en==='warehouse')expect(ls.find(l=>l.token==='left')?.item.ko).toBe('떠나다')
  if(i.en==='equation')expect(ls.find(l=>l.token==='ways')?.usage?.gloss).toBe('방법')
  if(i.en==='opera')expect(ls.find(l=>l.token==='in person')?.usage?.gloss).toBe('직접')
 }
})
it('keeps contextual B1 noun readings separate from unrelated literal meanings',()=>{
 const rows=originalB1('3-b1-13')
 expect(rows).toHaveLength(352)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='deadline')expect(ls.find(l=>l.token==='met')?.usage?.gloss).toBe('지키다')
  if(i.en==='adventure')expect(ls.find(l=>l.token==='there')?.item.ko).toBe('거기')
  if(i.en==='sleeper')expect(ls.find(l=>l.token==='light')?.usage?.gloss).toBe('잠이 얕은')
  if(i.en==='marinade')expect(i.ipa).toBe('ˌmɛɹɪˈneɪd')
  if(['forties','sixties','seventies'].includes(i.en))expect(i.exampleKo).toContain('화씨')
 }
})
it('checks B1 verb forms, particles, modifiers, and similar words in their examples',()=>{
 const rows=originalB1('3-b1-14')
 expect(rows).toHaveLength(488)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='bug'){
   expect(i.variants).toBe('bugs · bugged · bugging')
   for(const form of ['bugged','bugging'])expect(formCandidates(form).some(c=>c.id===i.id&&c.ko===i.ko)).toBe(true)
   for(const form of ['buged','buging'])expect(formCandidates(form).some(c=>c.id===i.id)).toBe(false)
  }
  if(i.en==='freeze'||i.en==='frozen')expect(ls.find(l=>l.token==='have')?.item.ko).toBe('가지다')
  if(i.en==='injure')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'in the fall',long:'넘어질 때'})
  if(['annoy','bloom','haggle'].includes(i.en))expect(ls.some(l=>l.grammar==='일반동사 의문문')).toBe(true)
  if(i.en==='ashamed')expect(ls.find(l=>l.token==='treated')?.usage?.gloss).toBe('대하다')
 }
})
it('checks single ambiguous word readings in 311 B1 contexts',()=>{
 const rows=originalB1('3-b1-15')
 expect(rows).toHaveLength(311)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='faith'&&i.ko==='신앙'){
   expect(ls.find(l=>l.token==='Her')?.item.ko).toBe('그녀의')
   expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'to her',long:'그녀에게'})
  }
  if(i.en==='roaming')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'plan',long:'요금제'})
  if(i.en==='nineties')expect(ls.find(l=>l.token==='could')?.item.ko).toBe('할 수도 있다')
  if(i.en==='leftovers')expect(ls.find(l=>l.token==='have')?.item.ko).toBe('먹다')
 }
})
it('checks B1 senses for family, travel, work and sports without duplicating aliases',()=>{
 const rows=originalB1('3-b1-16')
 expect(rows).toHaveLength(329)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='reuse')expect(i.ipa).toBe('ˌɹiˈjuz')
  if(i.en==='pastry'){
   expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'picked up',long:'샀다'})
   expect(ls.some(l=>l.token==='picked up')).toBe(false)
  }
  if(i.en==='prescription')expect(ls.find(l=>l.token==='pick up')?.item.ko).toBe('찾으러 가다')
  if(i.en==='bow')expect(ls.find(l=>l.token==='picked up')?.usage?.gloss).toBe('집어 들다')
  if(i.en==='report'&&i.ko==='보도하다')expect(ls.find(l=>l.token==='station')?.item.ko).toBe('방송국')
 }
})
it('validates B1 uses of run, catch and temperatures',()=>{
 const rows=originalB1('3-b1-17')
 expect(rows).toHaveLength(130)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(['twenties','thirties','eighties'].includes(i.en))expect(i.exampleKo).toContain('화씨')
  if(i.en==='former')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'ran into',long:'우연히 만났다'})
  if(i.en==='gasoline')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'ran out of',long:'~이 다 떨어졌다'})
  if(i.en==='multiple')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'sign in',long:'로그인하다'})
 }
})
it('distinguishes B1 service, mobile reception and idiomatic actions',()=>{
 const rows=originalB1('3-b1-18')
 expect(rows).toHaveLength(68)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='reception')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'cell',long:'휴대전화'})
  if(i.en==='adulthood')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'well into',long:'~이 되고도 한참'})
  if(i.en==='idiom')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'break the ice',long:'어색한 분위기를 풀다'})
  if(i.en==='kicker')expect(ls.find(l=>l.token==='missed')?.usage?.gloss).toBe('실패하다')
  if(i.en==='diploma')expect(i.ipa).toBe('dɪˈploʊmə')
 }
})
it('uses the complete phrase and correct senses for B1 collocations',()=>{
 const rows=originalB1('3-b1-19')
 expect(rows).toHaveLength(275)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const notes=sentenceReading(i,i.example!).notes
  if(i.en==='copywriter'){
   expect(notes).toContainEqual({short:'came up with',long:'생각해 냈다'})
   expect(ls.some(l=>l.token==='came up')).toBe(false)
  }
  if(i.en==='vary'){
   expect(notes).toContainEqual({short:'from season to season',long:'계절에 따라'})
   expect(ls.some(l=>l.grammar==='부정사')).toBe(false)
  }
  if(i.en==='tag'){
   expect(i.ko).toBe('이름표')
   expect(i.example).toBe('Here is your name tag.')
   expect(ls.find(l=>l.token==='name')?.item.ko).toBe('이름')
   const previous=sentenceReading(i,'I forgot to put on my name tag.').links
   expect(previous.find(l=>l.token==='put on')?.usage?.gloss).toBe('달다')
  }
  if(i.en==='chimpanzee')expect(i.ipa).toBe('ˌtʃɪmpænˈzi')
  if(i.en==='historic')expect(notes).toContainEqual({short:'opening',long:'개통'})
  if(i.en==='widen')expect(notes).toContainEqual({short:'opening',long:'입구'})
 }
})
it('keeps the second interview, repeated pronouns and so-that result clauses separate',()=>{
 const rows=originalB1('3-b1-20')
 expect(rows).toHaveLength(160)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const notes=sentenceReading(i,i.example!).notes
  if(i.en==='candidate'){
   expect(notes).toContainEqual({short:'second',long:'두 번째'})
   expect(notes.some(t=>t.long==='잠깐')).toBe(false)
  }
  if(i.en==='loss'&&i.ko==='상실'){
   expect(notes).toContainEqual({short:'for her',long:'그녀에게는'})
   expect(ls.filter(l=>l.token==='her').map(l=>l.item.ko)).toEqual(['그녀의'])
  }
  if(i.en==='pressure')expect(ls.find(l=>l.grammar==='일반동사 의문문')?.token).toBe('did you last have')
  if(i.en==='noun'||i.en==='verb')expect(ls.some(l=>l.token==='walk')).toBe(false)
  if(i.en==='resort')expect(notes).toContainEqual({short:'hot springs',long:'온천'})
  if(i.en==='uncomfortable')expect(notes.some(t=>t.short==='that'&&t.long.includes('so … that'))).toBe(true)
 }
})
it('separates B1 literal and idiomatic meanings in health, feelings and nature',()=>{
 const rows=originalB1('3-b1-21')
 expect(rows).toHaveLength(130)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const notes=sentenceReading(i,i.example!).notes
  if(i.en==='compliment')expect(ls.filter(l=>l.token==='her').map(l=>l.item.ko)).toEqual(['그녀를','그녀의'])
  if(i.en==='thoughtful')expect(notes).toContainEqual({short:'save',long:'맡아 두다'})
  if(i.en==='hopeful')expect(notes).toContainEqual({short:'clear up',long:'개다'})
  if(i.en==='network')expect(i.ipa).toBe('ˈnɛtˌwɝk')
  if(i.en==='backup')expect(i.ipa).toBe('ˈbækˌʌp')
 }
})
it('explains business and technology idioms in B1',()=>{
 const rows=originalB1('3-b1-22')
 expect(rows).toHaveLength(202)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const notes=sentenceReading(i,i.example!).notes
  if(i.en==='muggy')expect(notes).toContainEqual({short:'left the fan on',long:'선풍기를 켜 두었다'})
  if(i.en==='kingdom')expect(notes.some(t=>t.short==='takes place')).toBe(true)
  if(i.en==='insecure')expect(i.ipa).toBe('ˌɪnsəˈkjʊɹ')
  if(i.en==='kilobyte')expect(notes).toContainEqual({short:'takes up',long:'차지하다'})
 }
})
it('keeps social, work and weather vocabulary in context in B1',()=>{
 const rows=originalB1('3-b1-23')
 expect(rows).toHaveLength(126)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const notes=sentenceReading(i,i.example!).notes
  if(i.en==='downpour')expect(notes).toContainEqual({short:'got caught in',long:'뜻밖에 ~을 만났다'})
  if(i.en==='sewage')expect(notes).toContainEqual({short:'plant',long:'처리 시설'})
  if(i.en==='courtroom')expect(notes).toContainEqual({short:'fell silent',long:'조용해졌다'})
  if(i.en==='saltwater')expect(i.ipa).toBe('ˈsɑltˌwɔtɚ')
 }
})
it('checks the remaining B1 sports, equipment and travel examples',()=>{
 const rows=originalB1('3-b1-24')
 expect(rows).toHaveLength(118)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const notes=sentenceReading(i,i.example!).notes
  if(i.en==='hitter')expect(notes).toContainEqual({short:'came up to bat',long:'타석에 들어섰다'})
  if(i.en==='soloist')expect(notes).toContainEqual({short:'take a bow',long:'공연 후 인사하다'})
  if(i.en==='violinist')expect(ls.find(l=>l.token==='bow')?.item.ko).toBe('활')
  if(i.en==='accelerator')expect(notes).toContainEqual({short:'took her foot off',long:'발을 뗐다'})
 }
})
it('keeps B2 bills, payment status and direction distinct in each long prompt',()=>{
 const rows=entries.filter(i=>i.grade===4&&/^drill:(order|chores|menu|way|venue|visit)-/.test(i.id))
 expect(rows).toHaveLength(569)
 for(const i of rows){
  const {links,notes}=sentenceReading(i,i.en)
  if(i.pattern==='order-recheck'){
   expect(i.grammar).toBe('수동태')
   expect(notes).toContainEqual({short:'changed tables',long:'자리를 옮겼다'})
   expect(links.some(l=>l.token==='tables')).toBe(false)
  }
  if(i.pattern==='menu-order-missing'){
   expect(notes).toContainEqual({short:'went through',long:'처리됐다'})
   expect(links.some(l=>l.token==='went'||l.token==='through')).toBe(false)
  }
  if(i.pattern==='way-notice'){
   expect(i.grammar).toBe('과거완료진행')
   expect(i.ko).toContain('길을 잘못')
   expect(askedItem(i,{...question(i,'write',baseItems),edition:undefined}).ko).toContain('반대 방향')
  }
  if(i.pattern==='venue-holiday')expect(links.find(l=>l.token==='hours')?.usage?.gloss).toBe('운영 시간')
 }
})
it('keeps account balances, deadlines and both senses of missing in B2',()=>{
 const rows=entries.filter(i=>i.grade===4&&/^drill:(task|help|digital|device|class|reading|campus|office)-/.test(i.id))
 expect(rows).toHaveLength(1121)
 const audit=rows.filter(i=>i.slot==='work-audit')
 for(const item of audit){
  const all=[wordLinks(item),...[item.example,...item.alt??[]].flatMap(t=>t?[sentenceReading(item,t).links]:[])]
  for(const ls of all)expect(ls.find(l=>l.token==='balances')?.usage?.gloss,item.id).toBe('잔액')
 }
 for(const i of rows){
  if(i.pattern==='office-deadline')expect(wordLinks(i).find(l=>l.token==='by')?.usage?.gloss).toBe('~까지')
  if(i.pattern==='task-repeat'){
   const links=wordLinks(i)
   expect(links.some(l=>l.token==='risk'&&l.item.ko==='위험을 감수하다')).toBe(true)
   expect(links.filter(l=>l.token==='missing').map(l=>l.item.ko)).toEqual(i.slot==='study-quote'?['빠진','놓치다']:['놓치다'])
   if(i.slot==='study-page')expect(links.find(l=>l.token==='read')?.usage?.gloss).toContain('/rɛd/')
  }
  if(i.slot==='work-pay')expect([i.ko,i.literal].join(' ')).not.toContain('입금 내역')
 }
 const polite=entries.filter(i=>i.pattern==='office-favor'||i.pattern==='office-free')
 expect(polite).toHaveLength(156)
 expect(polite.every(i=>i.grammar==='정중한 부탁')).toBe(true)
})
it('keeps mood readings and the previous gerund prompt when a B2 activity changes',()=>{
 const rows=entries.filter(i=>i.grade===4&&/^drill:(mood|day|play|sport|land)-/.test(i.id))
 expect(rows).toHaveLength(781)
 const corrected=rows.filter(i=>i.pattern==='play-rethink'&&i.tip?.includes('persuade'))
 expect(corrected).toHaveLength(25)
 for(const i of corrected){
  expect(i.en).not.toMatch(/give (?:going|trying) /)
  const old=askedItem(i,{...question(i,'write',baseItems),edition:undefined})
  expect(old.en).toMatch(/give (?:going|trying) /)
  expect(old.tip).toContain('give something a try')
 }
 for(const i of rows){
  expect([i.ko,i.literal].join(' ')).not.toMatch(/기분이 든 기분|봐 보라고|느낀 기분/)
  if(i.pattern==='mood-letter')expect(sentenceReading(i,i.en).notes.some(n=>n.short==='moved out')).toBe(true)
  if(i.pattern==='day-change')expect(wordLinks(i).find(l=>l.token==='tell')?.usage?.gloss).toBe('알아차리다')
 }
})
it('separates a planner from a diary and a digital divide from a verb in B2',()=>{
 const rows=entries.filter(i=>i.grade===4&&/^drill:(debate|people)-/.test(i.id))
 expect(rows).toHaveLength(1477)
 for(const i of rows){
  const {links,notes}=sentenceReading(i,i.en)
  if(i.pattern==='debate-recommend')expect(i.grammar).toBe('정중한 부탁')
  if(i.slot==='role-urban')expect(notes.some(t=>t.short==='urban planner')).toBe(true)
  if(i.slot==='digital-access')expect(notes.some(t=>t.short==='digital divide')).toBe(true)
  if(i.slot==='clean-water')expect(i.ko).toContain('쓸 수 있는 환경')
  if(i.pattern==='people-ask'){
   expect(i.ko).toMatch(/^저를 .+ 한 분께 소개해/)
   expect(askedItem(i,{...question(i,'write',baseItems),edition:undefined}).ko).toContain('한 분을 소개해')
  }
  if(i.pattern==='debate-panel')expect(links.find(l=>l.token==='them')?.usage?.gloss).toBe('그 질문들에')
  if(i.pattern==='people-learning')expect(links.find(l=>l.token==='one')?.usage?.gloss).toContain('직업')
 }
})
it('distinguishes progress from a gerund and preserves the contexts of lost items, symptoms and bookings',()=>{
 const rows=entries.filter(i=>i.grade===4&&/^drill:(shop|object|body|symptom|habit|travel|stay)-/.test(i.id))
 expect(rows).toHaveLength(988)
 for(const i of rows){
  const ls=wordLinks(i)
  if(i.pattern==='habit-question')expect(ls.filter(l=>l.token==='was trying'||l.token==='was having').map(l=>l.grammar)).toEqual(['과거진행형','동명사'])
  if(i.pattern==='object-found-desk')expect(ls.find(l=>l.token==='turned in')?.usage?.gloss).toBe('분실물을 맡기다')
  if(i.pattern==='object-seat'||i.pattern==='object-worry')expect(ls.find(l=>l.token==='left')?.usage?.gloss).toBe('두고 오다')
  if(i.pattern==='symptom-state'){
   const alt=sentenceReading(i,i.alt![0]).links
   expect(alt.find(l=>l.token==="I've got")?.grammar).toBe('증상 말하기')
   expect(alt.some(l=>l.token==='got')).toBe(false)
  }
  if(i.pattern==='travel-book-early'&&!i.en.includes('available spot')){
   expect(askedItem(i,{...question(i,'write',baseItems),edition:undefined}).en).toContain('available spot')
   expect(ls.some(l=>l.token==='taken'&&l.usage?.gloss==='예약하다')).toBe(true)
  }
  expect([i.ko,i.literal].join(' ')).not.toContain('안쪽 쪽')
 }
})
it('retains issued B2 prompts and explains prices, assumptions and changes to a reservation',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level>=2&&!i.pattern)
 expect(rows).toHaveLength(89)
 for(const i of rows){
  if(i.id==='base-that-makes-sense'){
   expect(i.ko).toBe('그 말에는 일리가 있어요.')
   expect(askedItem(i,{...question(i,'write',baseItems),edition:undefined}).ko).toBe('그 말이 일리가 있어요.')
   expect(sentenceReading(i,i.en).notes.some(n=>n.long==='일리가 있다')).toBe(true)
  }
  if(i.id==='lesson:cafe-charge'){
   for(const s of [i.en,...i.alt!]){
    const links=sentenceReading(i,s).links
    expect(links.find(l=>l.token.endsWith('have misunderstood'))?.grammar).toBe('과거의 가능성')
    expect(links.some(l=>l.token==='have')).toBe(false)
   }
  }
  if(i.id==='lesson:order-late')expect(sentenceReading(i,i.en).notes.some(n=>n.long==='예약한 자리를 비워 두다')).toBe(true)
  if(i.id==='lesson:well-track')expect(wordLinks(i).find(l=>l.token==='run')?.item.ko).toBe('달리기')
 }
})
it('B2 keeps prediction, US verb stress and rising price notes in word examples',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level===1&&receipts.get(unitKey(i))?.batch==='4-b2-7')
 expect(rows).toHaveLength(260)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='consumer')expect(sentenceReading(i,i.example!).notes.some(t=>t.short==='driven up'&&t.long==='끌어올렸다')).toBe(true)
  if(i.en==='overcharge')expect(i.ipa).toBe('ˌoʊvɚˈtʃɑɹdʒ')
  if(i.en==='faint'||i.en==='vomit')expect(ls.find(t=>t.token==='was going to')?.grammar).toBe('과거 시점의 예상')
  if(i.en==='binary')expect(ls.find(t=>t.token.startsWith('does '))?.grammar).toBe('일반동사 의문문')
 }
})
it('B2 checks irregular repayment, digging in a yard and an educated adjective',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level===1&&receipts.get(unitKey(i))?.batch==='4-b2-8')
 expect(rows).toHaveLength(262)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='repay'){
   expect(i.variants).toBe('repays · repaid · repaying')
   expect(formCandidates('repaid').some(x=>x.id===i.id)).toBe(true)
   expect(formCandidates('repayed').some(x=>x.id===i.id)).toBe(false)
  }
  if(i.en==='learned')expect(i.ipa).toBe('ˈlɝnɪd')
  if(i.en==='armadillo'){
   expect(ls.some(t=>t.item.en==='dig in')).toBe(false)
   expect(sentenceReading(i,i.example!).notes.some(t=>t.short==='digging'&&t.long==='땅을 파고 있는')).toBe(true)
  }
 }
})
it('B2 distinguishes learned as a verb, radio waves and an adjective after it is',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level===1&&receipts.get(unitKey(i))?.batch==='4-b2-9')
 expect(rows).toHaveLength(266)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='expedition')expect(ls.find(t=>t.token==='learned')?.usage?.gloss).toBe('배웠다 · /lɝnd/')
  if(i.en==='entertaining'||i.en==='imitate')expect(ls.some(t=>t.grammar==='현재진행형')).toBe(false)
  if(i.en==='transmit')expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'radio waves',long:'전파'})
  if(i.en==='overlook')expect(i.ipa).toBe('ˌoʊvɚˈlʊk')
 }
})
it('B2 links a litter of kittens, the past tense of read and a passive with highly',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level===1&&receipts.get(unitKey(i))?.batch==='4-b2-10')
 expect(rows).toHaveLength(241)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='litter')expect(sentenceReading(i,i.example!).notes.some(t=>t.long==='새끼 고양이 네 마리를 한배에 낳았다')).toBe(true)
  if(i.en==='extract')expect(ls.find(t=>t.token==='read')?.usage?.gloss).toBe('읽었다 · /rɛd/')
  if(i.en==='highly')expect(ls.some(t=>t.token==='is highly respected'&&t.grammar==='수동태')).toBe(true)
  if(i.en==='overwhelming')expect(ls.some(t=>t.grammar==='과거진행형')).toBe(false)
  if(i.en==='effectively')expect(ls.find(t=>t.token==='learned')?.usage?.gloss).toBe('배웠다 · /lɝnd/')
 }
})
it('B2 resolves winds along a coast, open grassland and quadratic equations',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level===1&&receipts.get(unitKey(i))?.batch==='4-b2-11')
 expect(rows).toHaveLength(234)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='rugged')expect(ls.find(t=>t.token==='winds')?.usage?.gloss).toBe('구불구불 이어지다 · /waɪndz/')
  if(i.en==='grassland'){
   expect(ls.some(t=>t.token==='to open')).toBe(false)
   expect(ls.find(t=>t.token==='open')?.usage?.gloss).toBe('탁 트인')
  }
  if(i.en==='quadratic'){
   expect(i.ipa).toBe('kwɑˈdɹætɪk')
   expect(ls.find(t=>t.token==='learned')?.usage?.gloss).toBe('배웠다 · /lɝnd/')
  }
 }
})
it('B2 reads first class as a lesson while preserving first-class travel and both senses of her',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level===1&&receipts.get(unitKey(i))?.batch==='4-b2-12')
 expect(rows).toHaveLength(237)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='probability'||i.en==='statistics'){
   expect(ls.some(t=>t.item.id==='base-first-class')).toBe(false)
   expect(sentenceReading(i,i.example!).notes).toContainEqual({short:'first class',long:'첫 수업'})
   expect(entries.find(t=>t.id==='base-first-class')?.ko).toBe('일등석의')
  }
  if(i.en==='integrity')expect(ls.filter(t=>t.token==='her').map(t=>t.item.ko)).toEqual(['그녀를','그녀의'])
  if(i.en==='procure')expect(i.ipa).toBe('pɹəˈkjʊɹ')
 }
})
it('B2 separates relay from a race, and distinguishes training, public policy and nomination',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level===1&&receipts.get(unitKey(i))?.batch==='4-b2-13')
 expect(rows).toHaveLength(188)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='relay'){
   expect(i.ipa).toBe('ɹɪˈleɪ')
   expect(entries.find(t=>t.id===i.id&&t.ko==='계주')?.ipa).toBe('ˈɹiˌleɪ')
  }
  if(i.en==='nominate')expect(i.ipa).toBe('ˈnɑməˌneɪt')
  if(i.en==='algebra'||i.en==='calculus')expect(ls.find(t=>t.token==='taking')?.usage?.gloss).toBe('수강하다')
  if(i.en==='legislature'||i.en==='assembly')expect(ls.find(t=>t.token==='passed')?.usage?.gloss).toBe('통과시키다')
 }
})
it('B2 explains pet abuse, overload and a reduction in travel time',()=>{
 const rows=entries.filter(i=>i.grade===4&&i.level===1&&receipts.get(unitKey(i))?.batch==='4-b2-14')
 expect(rows).toHaveLength(161)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='abuse'){
   expect(i.ipa).toBe('əˈbjuz')
   expect(ls.find(t=>t.token==='whose')?.usage?.gloss).toContain('반려동물')
  }
  if(i.en==='overload')expect(i.ipa).toBe('ˌoʊvɚˈloʊd')
  if(i.en==='significantly')expect(ls.some(t=>t.token==='has significantly reduced'&&t.grammar==='현재완료')).toBe(true)
 }
})
it('C1 preserves old prompts and marks inversion, permission and pronouns',()=>{
 const rows=entries.filter(i=>i.grade===5&&/^drill:(menu|way|digital|class|reading|office)-/.test(i.id))
 expect(rows).toHaveLength(639)
 for(const i of rows){
  const links=wordLinks(i),notes=notation(i.en)
  expect(links.some(l=>l.ambiguous),i.id).toBe(false)
  const gloss=(word:string)=>links.find(l=>l.token===word)?.usage?.gloss
  const phrases=notes.map(n=>n.short)
  if(i.pattern==='office-action'){
   expect(gloss('over')).toBe('끝난')
   expect(gloss('they')).toBe('그 일을 맡을 사람')
   expect(phrases).toContain('Not until')
  }
  if(i.pattern==='office-promise')expect(phrases).toContain('Provided that')
  if(i.pattern==='digital-caused')expect(phrases).toContain('Only after')
  if(i.pattern==='menu-fix')expect(gloss('what')).toBe('~한 것')
  if(i.pattern==='way-detour')expect(links.find(l=>l.token==='Had we checked')?.grammar).toBe('가정법 도치')
  if(i.pattern==='reading-criteria'){
   expect(gloss('What')).toBe('~하는 것')
   expect(links.find(l=>l.token==='help')?.item.ko).toBe('도움')
   expect(i.en).toContain("without relying on anyone else's help")
   expect(askedItem(i,{...question(i,'write',baseItems),edition:undefined}).en).toContain("without looking at anyone else's work")
  }
 }
})
it('C1 keeps activity clauses, conditional pronouns, weather and currency contextual',()=>{
 const rows=entries.filter(i=>i.grade===5&&/^drill:(mood|day|play|craft|shop|habit|travel)-/.test(i.id))
 expect(rows).toHaveLength(525)
 for(const i of rows){
  const links=wordLinks(i),phrases=notation(i.en).map(n=>n.short)
  expect(links.some(l=>l.ambiguous),i.id).toBe(false)
  const usage=(s:string)=>links.find(l=>l.token===s)?.usage?.gloss
  expect([i.ko,i.literal].join(' ')).not.toContain('마음이 든 기분')
  if(i.pattern==='day-doc')expect(usage('it')).toBe('날씨를 나타내는 주어')
  if(i.pattern==='play-routine')expect(phrases).toContain('how little time')
  if(i.pattern==='play-view')expect(usage('excuse')).toBe('구실')
  if(i.pattern==='craft-experience'){
   expect(usage('While')).toBe('비록 ~이지만')
   if(i.slot!=='art-practice')expect(phrases).toContain('the art of')
   if(i.slot==='art-practice'){
    expect(i.en).toContain('practicing singing for just a year')
    expect(askedItem(i,{...question(i,'write',baseItems),edition:undefined}).en).toContain('the art of practicing singing')
   }
  }
  if(i.pattern==='shop-match'){
   expect(usage('amount')).toBe('금액')
   expect(phrases).toContain('for considerably less')
  }
 }
})
it('C1 recognizes relative whose, the space for background and an interview about qualifications',()=>{
 const rows=entries.filter(i=>i.grade===5&&/^drill:(debate|people)-/.test(i.id))
 expect(rows).toHaveLength(943)
 for(const i of rows){
  const links=wordLinks(i),phrases=notation(i.en).map(n=>n.short)
  expect(links.some(l=>l.ambiguous),i.id).toBe(false)
  const usage=(s:string)=>links.find(l=>l.token===s)?.usage?.gloss
  if(i.pattern==='people-ask')expect(i.ko).toMatch(/^저를 .* 한 분께 소개해/)
  if(i.pattern==='people-interview'){
   expect(usage('struck')).toBe('인상 깊게 다가오다')
   expect(usage('learned')).toBe('배웠다 · /lɝnd/')
  }
  if(i.pattern==='people-expect')expect(phrases).toContain('makes its way into')
  if(i.slot==='clean-water')expect(i.ko).toContain('쓸 수 있는 환경')
  if(i.pattern==='debate-voice')expect(usage('whose')).toBe('앞에 나온 사람들의')
  if(i.pattern==='debate-minority')expect(phrases).toContain('spoke up')
  if(i.pattern==='debate-rewrite'){
   expect(phrases).toContain('less space')
   if(i.slot==='public-space')expect(links.find(l=>l.token==='space')?.item.ko).toBe('공간')
  }
 }
})
it('C1 keeps passive verbs, feelings, and extra baggage separate from time',()=>{
 const rows=entries.filter(i=>i.grade===5&&!i.pattern&&i.level>1)
 expect(rows).toHaveLength(75)
 for(const i of rows){
  const links=wordLinks(i)
  expect(links.some(l=>l.ambiguous),i.id).toBe(false)
  for(const en of i.alt??[])expect(sentenceReading(i,en).links.some(l=>l.ambiguous),en).toBe(false)
  if(i.id==='lesson:emotion-trust'){
   expect(links.some(l=>l.grammar==='과거진행형')).toBe(false)
   expect(links.find(l=>l.token==='reassuring')?.item.ko).toBe('안심이 되는')
  }
  if(i.id==='lesson:gate-regret'){
   for(const en of [i.en,...i.alt??[]]){
    expect(notation(en).map(n=>n.long)).not.toContain('잠깐')
    expect(sentenceReading(i,en).links.find(l=>l.token==='second')?.item.ko).toBe('두 번째')
   }
  }
  if(i.id==='lesson:market-swap')expect(links.find(l=>l.token==='Had I known')?.grammar).toBe('가정법 도치')
  if(i.id==='lesson:work-delays')expect(links.find(l=>l.token==='further')?.usage?.gloss).toBe('추가적인')
  if(i.id==='lesson:work-pending')expect(links.find(l=>l.token==='open')?.usage?.gloss).toBe('유효한')
 }
})
it('C1 ties the verb coordinate and nominal transplant and recount to distinct pronunciations',()=>{
 const rows=entries.filter(i=>i.grade===5&&i.level===1&&receipts.get(unitKey(i))?.batch==='5-c1-5')
 expect(rows).toHaveLength(297)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='coordinate'){
   expect(i.ipa).toBe('koʊˈɔɹdəˌneɪt')
   expect(i.meanings).toContain('조율하다')
  }
  if(i.en==='transplant')expect(i.ipa).toBe('ˈtɹænˌsplænt')
  if(i.en==='recount')expect(i.ipa).toBe('ˈɹiˌkaʊnt')
  if(i.en==='segregation')expect(ls.find(l=>l.token==='documents')?.usage?.gloss).toBe('기록하다')
  if(i.en==='fir')expect(ls.find(l=>l.token==='tell')?.item.ko).toBe('구별하다')
  if(i.en==='despair')expect(notation(i.example!).map(n=>n.short)).toContain('gave up')
  if(i.en==='admission')expect(ls.find(l=>l.token==='guilt')?.usage?.gloss).toBe('잘못')
 }
})
it('C1 distinguishes an incentive from an obligation, promising as an adjective and the verb elaborate',()=>{
 const rows=entries.filter(i=>i.grade===5&&i.level===1&&receipts.get(unitKey(i))?.batch==='5-c1-6')
 expect(rows).toHaveLength(220)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  if(i.en==='incentive'&&i.ko==='장려책'){
   expect(ls.some(l=>l.grammar==='의무와 필요')).toBe(false)
   expect(ls.find(l=>l.token==='to participate')?.grammar).toBe('부정사')
   expect(ls.find(l=>l.token==='have')?.item.ko).toBe('있다')
  }
  if(i.en==='preliminary'||i.en==='conclusive'){
   expect(ls.some(l=>l.grammar==='현재진행형')).toBe(false)
   expect(ls.find(l=>l.token==='promising')?.usage?.gloss).toBe('전망이 좋은')
  }
  if(i.en==='elaborate')expect(i.ipa).toBe('ɪˈlæbəˌɹeɪt')
  if(i.en==='devotion')expect(ls.filter(l=>l.token==='her').map(l=>l.item.ko)).toEqual(['그녀의'])
  if(i.en==='enforce')expect(i.meanings).toContain('집행하다')
  if(i.en==='negotiation')expect(ls.find(l=>l.token==='followed')?.usage?.gloss).toBe('~의 뒤에 오다')
 }
})
it('C1 separates legal hearings, contractual obligations and learned from physical senses',()=>{
 const rows=entries.filter(i=>i.grade===5&&i.level===1&&receipts.get(unitKey(i))?.batch==='5-c1-7')
 expect(rows).toHaveLength(204)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const usage=(s:string)=>ls.find(l=>l.token===s)?.usage?.gloss
  if(i.en==='magistrate')expect(usage('heard')).toBe('심리하다')
  if(i.en==='motion')expect(usage('denied')).toBe('기각하다')
  if(i.en==='contractual')expect(usage('met')).toBe('이행하다')
  if(i.en==='exploit'||i.en==='mold')expect(usage('learned')).toBe('배웠다 · /lɝnd/')
  if(i.en==='iguana'){
   expect(i.ipa).toBe('ɪˈɡwɑnə')
   expect(ls.find(l=>l.token==='spotted')?.item.ko).toBe('발견하다')
  }
  if(i.en==='iris')expect(notation(i.example!).map(t=>t.long)).toContain('~을 따라 늘어서 있다')
 }
})
it('C1 distinguishes legal damages, computer strings and around-the-clock operations',()=>{
 const rows=entries.filter(i=>i.grade===5&&i.level===1&&receipts.get(unitKey(i))?.batch==='5-c1-8')
 expect(rows).toHaveLength(229)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const usage=(s:string)=>ls.find(l=>l.token===s)?.usage?.gloss
  if(i.en==='interoperate'){
   expect(i.ipa).toBe('ˌɪntɚˈɑpəˌɹeɪt')
   expect(usage('systems')).toBe('시스템')
  }
  if(i.en==='compensatory'||i.en==='punitive')expect(usage('damages')).toBe('손해 배상금')
  if(i.en==='tangent')expect(usage('point')).toBe('점')
  if(i.en==='concatenate')expect(usage('strings')).toBe('문자열')
  if(i.example!.includes('around the clock'))expect(notation(i.example!).map(t=>t.long)).toContain('24시간 내내')
 }
})
it('C1 teaches the two uses of sanction and the spelling of acquitted',()=>{
 const rows=entries.filter(i=>i.grade===5&&i.level===1&&receipts.get(unitKey(i))?.batch==='5-c1-9')
 expect(rows).toHaveLength(62)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const usage=(s:string)=>ls.find(l=>l.token===s)?.usage?.gloss
  if(i.en==='acquit'){
   expect(i.variants).toBe('acquits · acquitted · acquitting')
   expect(ls.find(l=>l.token==='charges')?.item.ko).toBe('혐의')
  }
  if(i.en==='executor')expect(notation(i.example!).map(t=>t.long)).toContain('그녀의 유언장')
  if(i.en==='intimidation')expect(i.exampleKo).toBe('목격자들은 협박 행위를 신고했어요.')
  if(i.en==='anesthesia')expect(usage('general')).toBe('전신의')
  if(i.en==='sanction')expect(i.pos==='명사'?i.ko==='승인':i.pos==='동사'&&i.ko==='제재하다').toBe(true)
  if(i.en==='discriminate')expect(notation(i.example!).map(t=>t.long)).toContain('~해서는 안 된다')
 }
})
it('C2 connects the hypothetical deadline and the opinions of panel speakers',()=>{
 const rows=entries.filter(i=>i.grade===6&&/^drill:(office|debate)-/.test(i.id))
 expect(rows).toHaveLength(325)
 for(const i of rows){
  const links=wordLinks(i),usage=(token:string)=>links.find(l=>l.token===token)?.usage?.gloss
  expect(links.some(l=>l.ambiguous),i.id).toBe(false)
  if(i.pattern==='office-accountability'){
   expect(usage('Were')).toContain('가정법 도치')
   expect(usage('it')).toBe('지금 확보한 정보')
   expect(i.tip).toContain('If the deadline were to')
  }
  if(i.pattern==='debate-neutral'){
   expect(usage('on')).toBe('~에 관한')
   expect(usage('differed')).toBe('의견이 다르다')
   expect(usage('those')).toBe('그')
  }
  if(i.pattern==='debate-voice')expect(i.ko).toContain('본인의 마지막 발언')
  if(i.pattern==='debate-minority')expect(i.ko).toContain('경험을 고려하지 않은 채')
 }
})
it('C2 reads passive, comparative and negative clauses in independent items and accepted answers',()=>{
 const rows=entries.filter(i=>i.grade===6&&!i.pattern&&i.level>1)
 expect(rows).toHaveLength(66)
 for(const i of rows){
  const links=wordLinks(i),usage=(token:string)=>links.find(l=>l.token===token)?.usage?.gloss
  expect(links.filter(l=>l.ambiguous),i.id).toEqual([])
  for(const form of [...i.alt??[],...i.example?[i.example]:[]])
   expect(sentenceReading(i,form).links.filter(l=>l.ambiguous),form).toEqual([])
  if(i.id==='lesson:civic-focus')expect(usage('curb')).toBe('줄이다')
  if(i.id==='lesson:civic-consent')expect(links.find(l=>l.token==='is obtained')?.grammar).toBe('수동태')
  if(i.id==='lesson:choices-duration')expect(usage('yet')).toBe('그렇지만')
  if(i.id==='lesson:civic-facts')expect(notation(i.alt![0]).map(t=>t.long)).toContain('뒷받침했다')
  if(i.id==='lesson:civic-appeal')expect(notation(i.en).map(t=>t.long)).toContain('~되었어야 했다')
  if(i.en.startsWith('Not until the committee'))expect(usage('appreciate')).toBe('이해하다')
 }
})
it('C2 retrieves the doubled n in underpin and explains spreading false information',()=>{
 const rows=entries.filter(i=>i.grade===6&&i.level===1&&receipts.get(unitKey(i))?.batch==='6-c2-3')
 expect(rows).toHaveLength(80)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const usage=(s:string)=>ls.find(l=>l.token===s)?.usage?.gloss
  if(i.en==='underpin'){
   expect(i.ipa).toBe('ˌʌndɚˈpɪn')
   expect(i.variants).toBe('underpins · underpinned · underpinning')
   for(const v of ['underpinned','underpinning'])expect(formCandidates(v).map(r=>r.id)).toContain(i.id)
   for(const v of ['underpined','underpining'])expect(formCandidates(v).map(r=>r.id)).not.toContain(i.id)
  }
  if(i.en==='apprehensive')expect(ls.find(l=>l.token==='move')?.item.ko).toBe('이사')
  if(i.en==='overhaul')expect(i.ipa).toBe('ˌoʊvɚˈhɑl')
  if(i.en==='disinformation')expect(usage('spread')).toBe('확산')
  if(i.en==='drift')expect(usage('readings')).toBe('측정값')
 }
})
it('C2 resolves a formal motion, barriers to change, and a case for pluralism',()=>{
 const rows=entries.filter(i=>i.grade===6&&i.level===1&&receipts.get(unitKey(i))?.batch==='6-c2-4')
 expect(rows).toHaveLength(113)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const usage=(s:string)=>ls.find(l=>l.token===s)?.usage?.gloss
  if(i.en==='adjourn')expect(usage('move')).toBe('정식으로 제안하다')
  if(i.en==='impunity'){
   expect(usage('should')).toBe('~해야 한다')
   expect(ls.find(l=>l.token==='break')?.item.ko).toBe('어기다')
  }
  if(i.en==='institutional'){
   expect(notation(i.example!).map(t=>t.long)).toContain('변화를 가로막는 장벽')
   expect(ls.some(l=>l.token==='to change'&&l.grammar)).toBe(false)
  }
  if(i.en==='pluralism')expect(notation(i.example!).map(t=>t.long)).toContain('~을 지지하는 근거를 제시한다')
  if(i.en==='levy')expect(ls.find(l=>l.token==='stays')?.item.ko).toBe('숙박')
 }
})
it('C2 distinguishes train services, court transcripts and career promotions and handles annulled',()=>{
 const rows=entries.filter(i=>i.grade===6&&i.level===1&&receipts.get(unitKey(i))?.batch==='6-c2-5')
 expect(rows).toHaveLength(150)
 for(const i of rows){
  expect(i.example&&i.exampleKo&&i.ipa,unitKey(i)).toBeTruthy()
  const ls=sentenceReading(i,i.example!).links
  expect(ls.filter(l=>l.ambiguous||l.item.id===i.id).map(l=>l.token),unitKey(i)).toEqual([])
  const usage=(s:string)=>ls.find(l=>l.token===s)?.usage?.gloss
  if(i.en==='annul'){
   expect(i.ipa).toBe('əˈnʌl')
   expect(i.variants).toBe('annuls · annulled · annulling')
   for(const v of ['annulled','annulling'])expect(formCandidates(v).map(r=>r.id)).toContain(i.id)
   for(const v of ['annuled','annuling'])expect(formCandidates(v).map(r=>r.id)).not.toContain(i.id)
  }
  if(i.en==='disruption'){
   expect(notation(i.example!).map(t=>t.long)).toContain('열차 운행')
   expect(ls.some(l=>l.token==='to train'&&l.grammar)).toBe(false)
   expect(usage('to')).toBe('~에')
  }
  if(i.en==='outweigh')expect(usage('benefits')).toBe('이점')
  if(['admissible','inadmissible'].includes(i.en))expect(usage('transcript')).toBe('녹취록')
  if(i.en==='meritocratic')expect(usage('promotion')).toBe('승진')
  if(i.en==='paradox')expect(ls.find(l=>l.token==='satisfied')?.item.ko).toBe('만족한')
 }
})
