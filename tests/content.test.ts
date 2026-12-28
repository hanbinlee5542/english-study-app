import {expect,it} from 'vitest'
import {readdirSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {issuedEdition} from '../src/domain/editions'
import {limits} from '../scripts/drafts'
import {grammarIndex,grammar,grammarFor,searchGrammar,wordTopics} from '../src/content/grammar'
import {decodeLessons,decodeTextPack} from '../src/content/lessons'
import {baseItems,loadLexicon,loadLessons,spellings} from '../src/content/bank'
import {emptyMeta,itemSchema,initialConfig,initialProfile,levels,profileSchema,type Item,type Profile} from '../src/domain/model'
import {filterItems,question,plan} from '../src/domain/plan'
import {buildProgress} from '../src/domain/progress'
import {begin,setSession,submit,next,edit,askedItem} from '../src/domain/session'
import {allMeanings,bookmark,inSense,nextSense,savedItem} from '../src/domain/senses'
import {legacySenses} from '../src/domain/legacySenses'
import {reviewRows,correction} from '../src/domain/review'
import {statsFor} from '../src/domain/report'
import {makeList} from '../src/storage/player'
import {relatedTo,similarTerms} from '../src/domain/relations'
import {splitText} from '../src/storage/sheet'
import {findWord,extractForms,formCandidates,pairedSpelling} from '../src/content/forms'
import {wordLinks,sentenceReading,cueEntries,patternRules,slotRules,tokensOf,notation} from '../src/content/reading'
import {actionFor,phraseFor,expressionAt,separableRules} from '../src/content/anchors'
import {dictationCue,homophones,pickOptions,pronunciationExample} from '../src/domain/catalog'
import {searchLibrary} from '../src/domain/library'
import {scenes,pictureData} from '../src/content/scenes'
import {artwork} from '../src/ui/Picture'
import {blankPrompt,fitsBlank} from '../src/domain/blank'
import {asWords,solutions,check,descriptionExamples,imageConcepts,normalize,closestExample} from '../src/domain/grade'
import {exampleRuns,hintsFor,maskedExample} from '../src/domain/hints'

const wordPack=readFileSync('public/data/words.bin')
const decodedWords=decodeTextPack(wordPack)
loadLexicon(decodedWords)
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))

it('D01, C01 opens the complete vocabulary from the smaller offline pack',()=>{
 const source=readFileSync('public/data/words.tsv')
 expect(decodedWords).toBe(source.toString('utf8'))
 expect(wordPack.byteLength).toBeLessThan(source.byteLength)
 expect(()=>decodeTextPack(new Uint8Array(0))).toThrow()
 expect(()=>decodeTextPack(new TextEncoder().encode('<html>loading</html>'))).toThrow()
 const badSize=Buffer.from(wordPack)
 badSize.writeUInt32LE(0xffffffff,badSize.length-4)
 expect(()=>decodeTextPack(badSize)).toThrow()
 expect(()=>decodeTextPack(wordPack.subarray(0,wordPack.length-10))).toThrow()
})

it('validates all content and stable IDs',()=>{
 const ids=new Set<string>()
 for(const item of baseItems){
  expect(itemSchema.safeParse(item).success,item.en).toBe(true)
  expect(ids.has(item.id),item.en).toBe(false)
  ids.add(item.id)
  if(item.chunks)expect(item.chunks.map(([part])=>part).join(' ')).toBe(item.en)
  if(item.senses){
    expect(new Set(item.senses.map(s=>s.ko)).size,item.en).toBe(item.senses.length)
    for(const sense of item.senses)expect(sense.ipa,item.en).toBeTruthy()
  }
 }
 for(const [n,name] of levels.entries())expect(baseItems.filter(i=>i.level===n+1).length,name).toBeGreaterThanOrEqual(10)
})

it('C06 links words by sense and prioritizes matching topics in grammar searches',()=>{
 const linked=new Set<string>()
 for(const {topic,en,pos,ko} of wordTopics){
  expect(grammarIndex.has(topic),topic).toBe(true)
  const words=pos==='표현'?baseItems.filter(i=>i.level===2&&(i.id.startsWith('phrase:')||i.id.startsWith('base-'))&&i.en.toLowerCase()===en):formCandidates(en).filter(i=>i.en.toLowerCase()===en&&i.pos===pos&&(!ko||i.ko===ko))
  expect(words.length,en+' '+pos+' '+ko).toBeGreaterThan(0)
  for(const item of words){
   const key=item.id+' '+item.ko
   expect(linked.has(key),key).toBe(false)
   linked.add(key)
   expect(grammarFor(item),key).toBe(topic)
  }
  expect(searchGrammar(en).map(r=>r[0]),en).toContain(topic)
 }
 expect(linked.size).toBeGreaterThanOrEqual(130)
 const can=findWord('can')!
 expect(grammarFor(can)).toBe('조동사')
 expect(grammarFor(inSense(can,'~해도 되다'))).toBe('가능성과 허락')
 expect(grammarFor(inSense(can,'캔'))).toBeUndefined()
 expect(grammarFor({...can,id:'personal-word'})).toBeUndefined()
 expect(grammarFor(findWord('rather')!)).toBe('정도를 나타내는 부사')
 expect(grammarFor(inSense(findWord('rather')!,'차라리'))).toBe('선호 표현')
 expect(grammarFor(inSense(findWord('sadly')!,'슬프게'))).toBeUndefined()
 expect(searchGrammar('would rather')[0][0]).toBe('선호 표현')
 expect(searchGrammar('Would you mind')[0][0]).toBe('정중한 부탁')
 expect(searchGrammar('  YOURSELVES ')[0][0]).toBe('재귀대명사')
 expect(searchGrammar('셀수없는명사')[0][0]).toBe('셀 수 없는 명사')
 expect(searchGrammar('I')[0][0]).toBe('인칭대명사')
 expect(searchGrammar('I')).toHaveLength(grammar.filter(row=>row[0]==='인칭대명사'||/\bi\b/i.test(row.join(' '))).length)
})

it('C06, F04 links the construction in the sentence and distinguishes similar patterns',()=>{
 const lessons=new Map(baseItems.filter(i=>i.id.startsWith('lesson:')).map(i=>[i.id.slice(7),grammarFor(i)]))
 for(const [id,query,title] of [
   ['mood-birthday','I wish I had','이미 지난 일에 대한 아쉬움'],
   ['kind-warning',"I'd appreciate it",'조심스럽게 부탁하기'],
   ['mood-perform','so ... that','정도와 결과'],
   ['feel-song','makes me','사역동사 make'],
   ['emotion-song','목적격 보어','목적어의 상태 설명'],
   ['meal-hot','too ~ to','한계를 나타내는 표현'],
   ['campus-study','find it','가목적어 it'],
   ['costume-sew','used to','예전의 습관과 상태'],
   ['neighbor-plans','were going to','과거의 계획'],
 ]){
  expect(lessons.get(id),id).toBe(title)
  expect(searchGrammar(query)[0]?.[0],query).toBe(title)
 }
 expect(searchGrammar('so that')[0][0]).toBe('목적을 나타내는 so that')
 expect(searchGrammar('get used to')[0][0]).toBe('익숙해지는 과정')
 expect(searchGrammar('should have')[0][0]).toBe('과거에 대한 후회')
 expect(searchGrammar('neither ~ nor')[0][0]).toBe('두 가지를 잇는 접속사')
 expect(searchGrammar('either of')[0][0]).toBe('둘 중 하나 또는 둘 다 아님')
})

it('C06 links selected grammar topics to a definition and a bilingual example',()=>{
 expect(grammarIndex.size).toBe(grammar.length)
 expect(grammar.every(row=>row.length===5&&row.every(t=>!!t.trim()))).toBe(true)
 const labels=new Set(baseItems.filter(item=>item.level>=3).map(item=>item.grammar))
 expect([...labels].filter(name=>!name||!grammarIndex.has(name))).toEqual([])
})
it('P01 separates senses across topics, restoration, grading and retries',()=>{
 const basic=baseItems.find(i=>i.en==='bank')!
 const river=filterItems([basic],{...initialConfig,topic:'자연',grade:3})[0]
 expect(basic.ko).toBe('은행')
 expect(river.ko).toBe('강둑')
 expect(filterItems([basic],{...initialConfig,topic:'여행',grade:3})).toHaveLength(0)
 expect(filterItems([basic],{...initialConfig,query:'강기슭'})).toEqual([river])
 const q=question(river,'meaning',baseItems)
 const s=begin('자연',[q])
 let p=profileSchema.parse(setSession(initialProfile(),s))
 p=submit(edit(p,s.id,{draft:'은행'}),s.id,q.id,basic)
 const a=p.attempts[p.sessions[s.id].submitted!]
 expect(a).toMatchObject({result:'wrong',sense:'강둑'})
 p=next(p,s.id,a.id,baseItems)
 const retry=p.sessions[s.id].queue[1]
 expect(retry).toMatchObject({retry:2,sense:'강둑'})
 expect(check(inSense(basic,retry.sense),retry,'강기슭')).toBe('correct')
 expect(check(river,q,'강의 가장자리')).toBe('self')
})
it('D01, D05 preserves the original gloss for existing single-sense cards without changing profile data',()=>{
 const items=new Map(baseItems.map(i=>[i.id,i]))
 expect(legacySenses.size).toBeGreaterThanOrEqual(58)
 for(const [word,old] of Object.entries({parallel:'병렬의',division:'분열',recess:'휴회',net:'공제 후의',stroke:'뇌졸중',pass:'지나가다',contact:'연락'})){
  expect(legacySenses.get('base-'+word)).toBe(old)
 }
 for(const [id,ko] of legacySenses){
  const item=items.get(id)!
  const meta={...emptyMeta(),saved:true}
  const q=question(item,'meaning',baseItems)
  delete q.sense
  expect(item.senses?.some(s=>s.ko===ko),id).toBe(true)
  expect(savedItem(item,meta).ko,id).toBe(ko)
  expect(askedItem(item,q).ko,id).toBe(ko)
  expect(askedItem(item,{...q,sense:item.ko}).ko,id).toBe(item.ko)
  expect(savedItem(item,{...meta,...bookmark(item)}).ko,id).toBe(item.ko)
  expect(meta).not.toHaveProperty('sense')
  expect(q).not.toHaveProperty('sense')
 }
 const child=items.get('base-child')!
 expect(child.senses).toBeUndefined()
 expect(bookmark(child)).toEqual({saved:true,sense:child.ko})
 expect(question(child,'spelling',baseItems).sense).toBe(child.ko)
 expect(makeList('guest','player',[child]).senses?.[child.id]).toBe(child.ko)
 const personal={...child,id:'user-dip',ko:'개인 뜻'}
 expect(bookmark(personal)).toEqual({saved:true})
 expect(question(personal,'meaning',baseItems)).toMatchObject({personal:{en:personal.en,ko:'개인 뜻'}})
})

it('D01, R06, T03 uses the old sense for mistakes, stats and due review, including filters',()=>{
 const dip=findWord('dip')!
 const ko='찍어 먹는 소스'
 expect(dip.ko).toBe('살짝 담그다')
 const items=new Map([[dip.id,dip]])
 const q=question(dip,'meaning',baseItems)
 delete q.sense
 const s=begin('이전 세트',[q])
 const now=Date.now()
 const p=submit(edit(setSession(initialProfile(),s),s.id,{draft:dip.ko}),s.id,q.id,dip,false,now-3600000)
 const wrong=Object.values(p.attempts)[0]
 expect(wrong).toMatchObject({result:'wrong',sense:ko})
 delete wrong.sense
 const frozen=JSON.stringify(p)
 const progress=buildProgress(p.attempts)
 const filter={query:'소스',date:'',kind:'',level:'',skill:'',star:false}
 const rows=reviewRows(progress.wrong,p,items,true,filter)
 expect(rows.map(r=>r.item.ko)).toEqual([ko])
 expect(correction(p,dip,wrong).answer).toBe(ko)
 expect(statsFor(p,progress,items,now,4).weak.map(w=>w.item.ko)).toEqual([ko])
 expect(nextSense(dip,dip.senses!,2,undefined,[wrong]).ko).toBe(ko)
 const options={pool:[dip],types:['meaning'] as const,size:1,ratio:100,progress,meta:p.meta,now}
 const due=plan({...options,types:[...options.types],recommended:true})
 expect(due.rows[0]?.item.ko).toBe(ko)
 const scoped=plan({...options,types:[...options.types],scope:{grade:2,topic:'',query:''}})
 expect(scoped.rows[0]?.item.ko).toBe(dip.ko)
 expect(JSON.stringify(p)).toBe(frozen)
})

it('C06 keeps related expressions attached to the right sense and excludes synonyms from distractors',()=>{
 const light=findWord('light')!
 const weight=inSense(light,'가벼운')
 expect(relatedTo(light)?.opposite??[]).toEqual([])
 expect(relatedTo(weight)?.opposite.map(i=>i.en)).toEqual(['heavy'])
 expect(relatedTo(findWord('heavy')!)?.opposite[0].ko).toBe('가벼운')
 expect(relatedTo(findWord('short')!)?.opposite[0].en).toBe('long')
 expect(relatedTo(inSense(findWord('short')!,'키가 작은'))?.opposite[0].en).toBe('tall')
 const reserved=inSense(findWord('book')!,'예약하다')
 expect(reserved.related).toMatch(/book a table/)
 expect(reserved.variants).toMatch(/booked/)
 expect(relatedTo(reserved)?.similar[0].en).toBe('reserve')
 expect(inSense(reserved,'책').example).toBe('My book is on the desk.')
 expect(inSense(reserved,'책').variants).toBeUndefined()
 const happy=findWord('happy')!,glad=findWord('glad')!
 expect(similarTerms(happy)?.has(glad.id)).toBe(true)
 for(const [en,other] of [['vet','veterinarian'],['pup','puppy'],['adorable','cute'],['cuddle','hug']]){
  const target=findWord(en)!,synonym=findWord(other)!
  expect(similarTerms(target)?.has(synonym.id),en).toBe(true)
  const distractors=['house','red','school'].map(w=>findWord(w)!)
  expect(pickOptions(target,[target,synonym,...distractors]).sort()).toEqual([target,...distractors].map(i=>i.ko).sort())
 }
 const limited=[happy,glad,...['book','green','day'].map(w=>findWord(w)!)]
 for(let i=0;i<10;i++){
  const choices=pickOptions(happy,limited)
  expect(choices).toHaveLength(4)
  expect(choices).not.toContain(glad.ko)
 }
})
it('P11 offers a named illustration, concept prompts and picture-only answers for every scene',()=>{
 const items=baseItems.filter(i=>i.picture)
 expect(items.map(i=>i.picture).sort()).toEqual(Object.keys(scenes).sort())
 expect(items.map(i=>i.picture).sort()).toEqual(Object.keys(artwork).sort())
 for(const level of [3,4]){
  for(const grade of [0,1,2,3]){
   const rows=filterItems(baseItems,{...initialConfig,level,grade,types:['describe']})
   expect(new Set(rows.map(i=>i.picture)).size,level+' / '+grade).toBeGreaterThanOrEqual(10)
  }
 }
 for(const item of items){
  const q=question(item,'describe',baseItems)
  const current=pictureData(item.picture)!
  expect(current.label).toMatch(/[가-힣]/)
  expect(new Set(current.examples).size).toBeGreaterThanOrEqual(3)
  expect(current.descriptions.map(([en])=>en)).toEqual(current.examples)
  expect(new Set(current.examples).size).toBe(current.descriptions.length)
  for(const [en,ko] of current.descriptions){
   expect(en,item.id).toMatch(/[.!?]$/)
   expect(ko,en).toMatch(/[가-힣][.!?]$/)
   const feedback=descriptionExamples(item,en)
   expect(feedback.alternatives.some(([text])=>text===en||text===item.en),en).toBe(false)
   if(feedback.translation)expect(feedback.translation).toBe(ko)
  }
  const examples=[item.en,...(item.alt??[]),...current.examples]
  for(const [n,group] of current.concepts.entries()){
   expect(examples.some(line=>imageConcepts(item,line)[n].found),item.en+' / '+group[0]).toBe(true)
  }
  expect(imageConcepts(item,item.en).some(c=>c.found),item.en).toBe(true)
  expect(check(item,q,'That could be something else.')).toBe('self')
  for(const sample of current.examples)expect(check(item,q,sample)).toBe('correct')
 }
 const coffee=items.find(i=>i.picture==='coffee')!
 expect(check(coffee,question(coffee,'write',baseItems),"There's a cup of coffee.")).toBe('self')
 expect(descriptionExamples(coffee,'there is a cup of coffee')).toEqual({
  translation:'커피가 한 잔 있어요.',alternatives:[["It's a cup of coffee.","커피 한 잔이에요."],['I see a cup of coffee.','커피 한 잔이 보여요.']]
 })
 expect(descriptionExamples(coffee,coffee.en).translation).toBeUndefined()
 expect(descriptionExamples(coffee,'This is my coffee.').translation).toBeUndefined()
})
it('C04, C06 groups irregular forms, keeps exact headwords and rejects ambiguous guesses',()=>{
 expect(extractForms(['went','go','gone','children','opened','opens','churches','dogs','walking','coffee','coffee'].map(x=>[x,''])).map(([w])=>w)).toEqual(['go','child','open',findWord('church')?'church':'churches',findWord('dog')?'dog':'dogs','walking','coffee'])
 expect(formCandidates('walking').map(i=>[i.en,i.ko,i.pos])).toEqual(expect.arrayContaining([['walking','걷기','명사'],['walk','걷다','동사']]))
 for(const singular of ['moose','sheep','deer','reindeer','bison','cattle','livestock']){
  expect(findWord(singular)?.en).toBe(singular)
  expect(findWord(singular+'s')).toBeUndefined()
 }
 for(const [base,...forms] of [
   ['grandchild','grandchildren'],['one','ones'],['soon','sooner','soonest'],['green','greener','greenest'],
   ['radius','radii'],['craftswoman','craftswomen'],['forewoman','forewomen'],['centimeter','centimetres'],['millimeter','millimetres'],
   ['ox','oxen'],['tug','tugged','tugging'],['wag','wagged','wagging'],['pet','petted','petting'],['sneak','sneaked','snuck'],
   ['hoof','hooves','hoofs'],['cactus','cacti','cactuses'],['volcano','volcanoes','volcanos'],['buffalo','buffaloes','buffalos'],
 ]){
  for(const word of forms)expect(findWord(word)?.en,word).toBe(base)
  expect(extractForms([base,...forms].map(w=>[w,''])).map(([w])=>w)).toEqual([base])
 }
 expect(findWord('debrises')).toBeUndefined()
 expect(findWord('wrote')?.en).toBe('write')
 expect(findWord('bought')?.en).toBe('buy')
 expect(findWord('glasses')?.ko).toBe('안경')
 expect(findWord("mother’s")?.en).toBe('mother')
 expect(findWord('stopped')?.en).toBe('stop')
 expect(findWord('studied')?.en).toBe('study')
 expect(findWord('unregisteredcustomword')).toBeUndefined()
})
it('P03 all public words have four distinct answers with only one matching sense',()=>{
 for(const item of baseItems.filter(i=>i.level===1)){
  const options=pickOptions(item,baseItems)
  if(new Set(options).size!==4||options.filter(v=>allMeanings(item).includes(v)).length!==1)throw Error(item.en+' '+options.join(','))
 }
})
it('C03, C06 puts the matching meaning or inflected lemma first without changing bookmarks',()=>{
 const bank=findWord('bank')!
 const shortlist=[bank]
 const folders={[bank.id]:{...emptyMeta(),saved:true,sense:'은행'}}
 const lookup=(word:string)=>searchLibrary(baseItems,folders,word,{forms:formCandidates(word)})[0]
 expect(lookup('강기슭')).toMatchObject({en:'bank',ko:'강둑'})
 expect(lookup('booked')).toMatchObject({en:'book',ko:'예약하다'})
 expect(lookup('lain')).toMatchObject({en:'lie',ko:'눕다'})
 expect(lookup('PIN')).toMatchObject({en:'PIN',ko:'비밀번호'})
 expect(lookup('pin')).toMatchObject({en:'pin',ko:'핀'})
 expect(lookup('wound')).toMatchObject({en:'wound',ko:'상처'})
 expect(searchLibrary(shortlist,folders,'강기슭',{allSenses:false})).toHaveLength(0)
 const nature={grade:3,topic:'자연'}
 expect(searchLibrary(shortlist,folders,'bank',nature)[0]).toMatchObject({en:'bank',ko:'강둑'})
 expect(searchLibrary(shortlist,folders,'',nature)[0]).toMatchObject({en:'bank',ko:'강둑'})
 expect(searchLibrary(shortlist,folders,'은행',nature)).toHaveLength(0)
 expect(searchLibrary(shortlist,folders,'',{...nature,allSenses:false})).toHaveLength(0)
 expect(searchLibrary(shortlist,folders,'bank',{...nature,grade:1})).toHaveLength(0)
 expect(bank.ko).toBe('은행')
 expect(folders[bank.id].sense).toBe('은행')
})
it('P01–03 recognizes dictionary placeholder marks and supplies a clue for ambiguous phrases',()=>{
 const seem=findWord('seem')!
 const q=question(seem,'meaning',baseItems)
 for(const answer of ['인 것 같다','~인 것 같다','～인것같다','∼ 인 것 같다.']){
  expect(check(seem,q,answer)).toBe('correct')
 }
 expect(check(seem,q,'아닌 것 같다')).not.toBe('correct')
 expect(check({...seem,ko:'2~3일'},q,'23일')).not.toBe('correct')
 for(const [word,gloss] of [['before','하기 전에'],['until','할 때까지']]){
  const clause=inSense(findWord(word)!,gloss)
  const answer=word==='before'?'전에':'까지'
  expect(check(clause,q,'~'+answer)).toBe('correct')
  expect(check(clause,q,answer)).toBe('correct')
 }
 const find=baseItems.find(i=>i.en==='find out')!
 const figure=baseItems.find(i=>i.en==='figure out')!
 expect(find.ko).toBe(figure.ko)
 for(const item of [find,figure]){
  const prompt=question(item,'spelling',baseItems)
  expect(prompt.cue).toBeUndefined()
  expect(prompt.item).toBe(item.id)
  expect(check(item,prompt,item.en)).toBe('correct')
 }
 for(const [form,head] of [['zipped','zip'],['overspent','overspend'],['outgrown','outgrow'],['resold','resell'],['outbidding','outbid']]){
  expect(findWord(form)?.en).toBe(head)
 }
})
it('P07, P08 preserve a one-word answer when listening to the pronunciation in its sentence',()=>{
 const words=baseItems.filter(i=>i.level===1&&new Set(i.senses?.map(s=>s.ipa)).size>1)
 expect(words.length).toBeGreaterThanOrEqual(47)
 for(const word of words){
  for(const sense of word.senses!){
   const item=inSense(word,sense.ko)
   const q=question(item,'dictate',baseItems)
   const clip=pronunciationExample(item)
   expect(clip,item.en+' '+item.ko).toBe(item.example)
   expect(clip).toBeTruthy()
   expect(q.cue).toBeTruthy()
   expect(q.cue).not.toMatch(/[a-z]/i)
   expect(hintsFor(item,q).meaning).toBe('')
   expect(hintsFor(item,q).example).toBe('')
   expect(check(item,q,item.en)).toBe('correct')
   expect(check(item,q,clip!)).toBe('wrong')
  }
 }
 const bow=findWord('bow')!
 expect(pronunciationExample(inSense(bow,'활'))).toBe('He picked up his bow and arrow.')
 expect(pronunciationExample(inSense(bow,'절하다'))).toContain('bow to')
 expect(pronunciationExample({...bow,id:'user-1'})).toBeUndefined()
 expect(pronunciationExample({...bow,example:'A rainbow appeared.'})).toBeUndefined()
 expect(pronunciationExample(findWord('bank')!)).toBeUndefined()
 const sow=inSense(findWord('sow')!,'암퇘지')
 const sew=findWord('sew')!
 const bank=[sow,sew,...['book','apple','garden'].map(w=>findWord(w)!)]
 expect(homophones(sow,bank).some(v=>v.en==='sew')).toBe(false)
 for(let n=0;n<10;n++)expect(question(sow,'listen',bank).choices).not.toContain(sew.ko)
 expect(check(sow,question(sow,'repeat',bank),'sew',false,bank)).toBe('self')
 expect(check(sow,question(sow,'dictate',bank),'sew',false,bank)).toBe('wrong')
})
it('P07, P08 distinguish words that share a pronunciation across meanings and question sets',()=>{
 const sea=findWord('sea')!,see=findWord('see')!
 const words=baseItems.filter(i=>i.level===1)
 const sameSounds=words.filter(i=>homophones(i,baseItems).length>0)
 expect(sameSounds.length).toBeGreaterThan(110)
 for(const word of sameSounds){
  const others=homophones(word,baseItems)
  const q=question(word,'dictate',baseItems)
  expect(q.cue,word.en).toBeTruthy()
  expect(q.cue,word.en).not.toMatch(/[a-z]/i)
  expect(hintsFor(word,q).meaning,word.en).toBe('')
  expect(check(word,q,word.en),word.en).toBe('correct')
  const listening=question(word,'listen',baseItems)
  expect(listening.choices).toHaveLength(4)
  for(const other of others){
    expect(other.id).not.toBe(word.id)
    if(other.ko!==word.ko)expect(listening.choices,word.en).not.toContain(other.ko)
  }
 }
 expect(dictationCue(sea,baseItems)).toBe('바다')
 expect(dictationCue(see,baseItems)).toBe('보다')
 expect(dictationCue({...sea,ko:'SEA 바다',meanings:['큰 바다']},baseItems)).toBe('큰 바다')
 expect(dictationCue({...sea,id:'user-sea'},baseItems)).toBeUndefined()
 expect(dictationCue(findWord('coffee')!,baseItems)).toBeUndefined()
 expect(homophones(findWord('two')!,baseItems).map(i=>i.en).sort()).toEqual(['to','too'])
 const sow=findWord('sow')!
 expect(homophones(inSense(sow,'씨를 뿌리다'),baseItems).map(i=>i.en)).toContain('sew')
 expect(homophones(inSense(sow,'암퇘지'),baseItems).map(i=>i.en)).not.toContain('sew')
 const limited=[sea,see,...['book','apple','garden'].map(w=>findWord(w)!)]
 for(let n=0;n<20;n++)expect(question(sea,'listen',limited).choices).not.toContain(see.ko)
 expect(pickOptions(sea,[sea,see,...limited.slice(2,4)],true)).toHaveLength(0)
 expect(check(sea,question(sea,'dictate',baseItems),'see',false,baseItems)).toBe('wrong')
 const two=findWord('two')!,too=findWord('too')!
 for(const type of ['speak','repeat'] as const){
  expect(check(sea,question(sea,type,baseItems),'SEE.',false,baseItems)).toBe('self')
  expect(check(two,question(two,type,baseItems),'2',true,baseItems)).toBe('correct')
  expect(check(too,question(too,type,baseItems),'2',false,baseItems)).toBe('self')
  expect(check(two,question(two,type,baseItems),'3',false,baseItems)).toBe('wrong')
 }
 expect(check(two,question(two,'spelling',baseItems),'2',false,baseItems)).toBe('wrong')
 expect(check(sea,question(sea,'repeat',baseItems),'seed',false,baseItems)).toBe('wrong')
})
it('P03, P08 match word category, phrase function or a common sentence frame where possible',()=>{
 const coat=findWord('overcoat')!
 const clothing=new Set(baseItems.filter(i=>i.level===1&&i.grade===coat.grade&&i.pos===coat.pos&&i.topic===coat.topic).map(i=>i.ko))
 const order=baseItems.find(i=>i.en==='Could I have an iced latte instead?')!
 const variations=new Set(baseItems.filter(i=>i.level===order.level&&(i.pattern===order.pattern||i.slot===order.slot)).map(i=>i.ko))
 const chore=baseItems.find(i=>i.pattern==='chores-phrase')!
 const actions=new Set(baseItems.filter(i=>i.level===2&&i.topic===chore.topic&&(
   i.grammar==='동사구'||i.pos==='동사구'||/(?:다|하기)$/.test(i.ko)
 )).map(i=>i.ko))
 for(const [target,group] of [[coat,clothing],[order,variations],[chore,actions]] as const){
  for(let round=0;round<10;round++){
   const options=question(target,round%2?'choice':'listen',baseItems).choices
   expect(options).toHaveLength(4)
   expect(options.every(v=>group.has(v)),options.join(' / ')).toBe(true)
  }
 }
})
it('C01 counts distinct headwords once across grades and excludes inflection families',()=>{
 const stats=JSON.parse(readFileSync('public/data/lexicon.json','utf8'))
 const sources=readFileSync('content/families.txt','utf8').trim().split(/\r?\n/).filter(s=>s&&!s.startsWith('#'))
 const families=new Map<string,string>()
 for(const line of sources){
   const [head,...forms]=line.toLowerCase().split(' ')
   for(const word of forms)families.set(word,head)
 }
 const words=baseItems.filter(i=>i.level===1)
 const grades=new Map<string,number>()
 for(const item of words){
  const word=item.en.toLowerCase()
  const head=families.get(word)??word
  grades.set(head,Math.min(grades.get(head)??6,item.grade))
 }
 expect(words.length).toBe(stats.spellings)
 expect(grades.size).toBe(stats.headwords)
 expect(Array.from({length:7},(_,g)=>[...grades.values()].filter(v=>g===v).length)).toEqual(stats.byGrade)
 expect([...grades.values()].filter(v=>v<=3).length).toBe(stats.basic)
 expect(stats.basic).toBeGreaterThanOrEqual(3000)
 expect(words.filter(i=>!i.ipa).map(i=>i.en)).toEqual([])
})
it('C02, F04, C06 verifies bilingual examples against the learner dictionary and counts unique pairs',()=>{
 const report=JSON.parse(readFileSync('public/data/lexicon.json','utf8')).examples
 const pairs=new Set<string>()
 const missingByGrade=Array(7).fill(0)
 const dictionary=new Map(baseItems.filter(i=>i.level===1).map(i=>[i.en.toLowerCase(),i]))
 let spellings=0
 for(const word of dictionary.values()){
  const entries=word.senses??[word]
  if(entries.every(s=>s.example&&s.exampleKo))spellings++
  else missingByGrade[word.grade]++
  for(const sense of entries){
   if(!sense.example?.trim()||!sense.exampleKo?.trim())throw Error('Missing bilingual example '+word.en+' / '+sense.ko)
   pairs.add(sense.example.toLowerCase().trim()+'\t'+sense.exampleKo.trim())
  }
 }
 expect(report).toEqual({spellings,pairs:pairs.size,missingByGrade})
 expect(missingByGrade).toEqual([0,0,0,0,0,0,0])
 expect(findWord('toilet')?.related).toContain("Where's the restroom?")
 expect(inSense(findWord('toilet')!,'변기').related).toBeFalsy()
 for(const file of readdirSync('content/examples').filter(f=>f.endsWith('.txt'))){
  for(const row of readFileSync('content/examples/'+file,'utf8').split(/\r?\n/)){
   if(!row||row.startsWith('#'))continue
   const [targets,en,ko]=row.split('|')
   for(const ref of targets.toLowerCase().split(' ')){
    const [base,token=base]=ref.split(':')
    const word=dictionary.get(base)
    if(!word||word.example!==en||word.exampleKo!==ko)throw Error('Mismatched example '+ref)
    if(!formCandidates(token).some(i=>i.id===word.id))throw Error('Check example inflection '+ref)
   }
  }
 }
})
it('F04, C06 reads word and phrase examples independently and never links back to the open headword',()=>{
 const child=findWord('child')!
 expect(sentenceReading(child,child.example!).links.map(l=>[l.token,l.grammar??l.item.ko])).toEqual([
   ['Three','셋'],['are playing','현재진행형'],['playing','놀다'],['outside','밖에']
 ])
 const stats={examples:0,linked:0,grammar:0,choices:0,terms:0}
 const report=process.env.DAYLING_EXAMPLES?new Map<string,string[][]>():null
 const missing=new Map<string,string[]>()
 for(const entry of baseItems){
  if(entry.level>2)continue
  for(const sense of entry.senses??[entry]){
   if(!sense.example)continue
   const item=inSense(entry,sense.ko)
   const {links,notes}=sentenceReading(item,sense.example)
   stats.examples++
   if(links.length||notes.length)stats.linked++
   for(const link of links){
    if(link.grammar){stats.grammar++;continue}
    if(link.choices)stats.choices++
    stats.terms++
    if(link.item.id===item.id||link.choices?.some(i=>i.id===item.id))throw Error('Self reference in '+sense.example)
   }
   report?.set(item.en+'|'+item.ko+'|'+sense.example,links.map(l=>[l.token,l.item.en,l.grammar??l.item.ko,...(l.choices?.map(i=>i.ko)??[])]))
   const tokens=tokensOf(sense.example).map(t=>t.toLowerCase())
   const explained=new Set([...notes.flatMap(n=>n.short.toLowerCase().split(' ')),...item.en.toLowerCase().split(' ')])
   for(let n=0;n<tokens.length;n++){
    const phrase=expressionAt(tokens,n)
    if(phrase){n+=phrase.parts.length-1;continue}
    const token=tokens[n]
    if(!token||explained.has(token)||formCandidates(token).length)continue
    if(!missing.has(token))missing.set(token,[])
    missing.get(token)!.push(sense.example)
   }
  }
 }
 expect(stats.linked).toBeGreaterThan(5000)
 expect(stats.linked).toBe(stats.examples)
 if(report){
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/examples.json',JSON.stringify({stats,entries:Object.fromEntries(report),missing:Object.fromEntries(missing)}))
 }
 expect([...missing].map(([word,lines])=>[word,lines[0]])).toEqual([])
},30000)
it('F03 allows a spelling example without giving away the word or an inflected form',()=>{
 const child=findWord('child')!
 expect(hintsFor(child,question(child,'spelling',baseItems)).example).toBe('Three _____ are playing outside.')
 expect(maskedExample(findWord('chair')!)).toContain('two _____.')
 expect(maskedExample({...child,example:'One child and five children.'})).toBe('One _____ and five _____.')
 expect(exampleRuns({...child,example:'One child and five children.'}).filter(r=>r.kind==='focus').map(r=>r.text)).toEqual(['child','children'])
 expect(maskedExample({...child,example:'Child!'})).toBe('')
 expect(maskedExample({...child,example:'I have a pencil.'})).toBe('')
 const holiday=inSense(findWord('book')!,'예약하다')
 expect(maskedExample(holiday)).toBe("I'd like to _____ a room for two nights.")
 expect(hintsFor(holiday,question(holiday,'spelling',baseItems)).example).toBe("I'd like to _____ a room for two nights.")
 expect(hintsFor(holiday,question(holiday,'choice',baseItems)).example).toBe('')
 const pickup=baseItems.find(i=>i.en==='pick up')!
 expect(maskedExample({...pickup,example:'I picked up the tickets.'})).toBe('I _____ the tickets.')
 for(const type of ['listen','dictate','speak'] as const){
  expect(hintsFor(child,question(child,type,baseItems))).toMatchObject({example:'',tip:''})
 }
})

it('C02, F04 keeps aligned English and Korean segments, matching particles and alternative forms',()=>{
 const rows=new Map(baseItems.filter(i=>i.pattern).map(i=>[i.id,i]))
 expect(rows.get('drill:order-me:iced-tea')).toMatchObject({en:"I'll have a glass of iced tea.",ko:'저는 아이스티 한 잔으로 할게요.',alt:['I will have a glass of iced tea.']})
 expect(rows.get('drill:order-me:green-tea')?.ko).toBe('저는 녹차로 할게요.')
 expect(rows.get('drill:chores-rush:dishes')?.chunks?.[2]).toEqual(['I would have washed the dishes','나는 설거지를 했을 것이다'])
 expect(rows.get('drill:day-like:weather-overcast')?.en).toBe('an overcast day')
 expect(rows.get('drill:day-week:weather-hot')?.ko).toBe('내일은 더울지도 몰라요.')
 expect(rows.get('drill:task-already:device-reset')?.en).toBe("I've already reset the password.")
 expect(rows.get('drill:class-teach:study-page')?.ko).toContain('읽으라고')
 expect(rows.get('drill:play-health:land-forest')?.ko).toContain('걸으면')
 expect(rows.get('drill:play-sis:play-tennis')?.en).toContain('often plays tennis')
 expect(rows.has('drill:play-tradition:game-video')).toBe(false)
 expect(rows.has('drill:office-accountability:work-arrange')).toBe(false)
 expect(rows.get('drill:people-iam:role-electrician')?.en).toBe("I'm an electrician.")
 expect(rows.get('drill:people-iam:role-doctor')?.ko).toBe('저는 의사예요.')
 expect(rows.get('drill:shop-try:shop-shirt')?.alt).toContain('Can I try on this shirt?')
 expect(rows.get('drill:shop-head:shop-cap')?.ko).toContain('써 봐도')
 expect(rows.has('drill:shop-size:shop-fan')).toBe(false)
 expect(rows.has('drill:shop-install:shop-shirt')).toBe(false)
 expect(rows.get('drill:debate-missing:road-safety')?.alt).toContain('Road safety was not mentioned in the article.')
 const sentences=new Set<string>()
 for(const item of rows.values()){
   const normalized=item.en.toLowerCase().replace(/[^a-z0-9é]/g,'')
   if(item.level>2&&item.alt?.some(s=>!/^[A-Z].+[.!?]$/.test(s)))throw Error('Alternative '+item.id)
   if(sentences.has(normalized)||!item.tip||!item.grammar||!item.slot||!item.ko||!item.en||
     item.level>=7&&(!item.literal||!item.chunks||item.chunks.length<3||item.chunks.some(v=>!v[1])))throw Error('Invalid '+item.id)
   sentences.add(normalized)
 }
})
it('C01–02 the coverage report counts trainable public expressions exactly once, separate from alternatives',()=>{
 const report=JSON.parse(readFileSync('public/data/lessons.json','utf8'))
 const lexicon=JSON.parse(readFileSync('public/data/lexicon.json','utf8'))
 expect(report.source).toBe('Dayling')
 expect(report.release).toBe(lexicon.version)
 expect(report.usage).toBeTruthy()
 expect(report.review).toBeTruthy()
 const pool=baseItems.filter(i=>i.level>1)
 const drills=pool.filter(i=>i.pattern)
 expect(report.units.patterns).toBe(new Set(drills.map(i=>i.pattern)).size)
 expect(report.units.situations).toBe(new Set(drills.map(i=>i.slot)).size)
 expect(report.unique.phrases).toBe(pool.filter(i=>i.level===2).length)
 expect(report.unique.sentences).toBe(pool.filter(i=>i.level>2).length)
 expect(report.patternPractice.sentences).toBe(drills.filter(i=>i.level>2).length)
 const approved=pool.filter(i=>i.id.startsWith('lesson:'))
 expect(report.reviewed.sentences).toBe(approved.length)
 expect(report.reviewed.sources.flatMap((row:{items:string[]})=>row.items)).toEqual(approved.map(i=>i.id))
 expect(report.unique.sentences).toBe(report.selected.sentences+report.reviewed.sentences+report.patternPractice.sentences)
 // An available sentence combination should support a full 10-question set.
 const counts=new Map<string,number>()
 for(const item of pool){
  if(item.level<3)continue
  const key=[item.topic,item.grade,item.level].join(' ')
  counts.set(key,(counts.get(key)??0)+1)
 }
 expect(counts.size).toBeGreaterThanOrEqual(246)
 for(const [name,count] of counts)expect(count,name).toBeGreaterThanOrEqual(10)
 for(const [topic,grade,level] of [
  ['여행',0,3],['학교',3,8],['기술',6,6],['기술',6,7],['사회',6,8]
 ] as const){
  const rows=filterItems(pool,{...initialConfig,topic,level,grade,types:['write']})
  expect(rows.length).toBe(counts.get([topic,grade,level].join(' ')))
 }
 for(const [topic,value] of Object.entries(report.byTopic)){
  const values=pool.filter(i=>i.topic===topic)
  expect(value).toMatchObject({byLevel:Array.from({length:7},(_,n)=>values.filter(i=>i.level===n+2).length),byGrade:Array.from({length:7},(_,n)=>values.filter(i=>i.grade===n).length)})
 }
})
it('C01 excludes contracted repeats and confirms every published answer is usable in the learner interface',()=>{
 const byText=new Map<string,string>()
 const problems:string[]=[]
 const pool=baseItems.filter(item=>item.level>1)
 for(const item of pool){
   const text=normalize(item.en).replace(/[^a-z0-9é]/g,'')
   const previous=byText.get(text)
   if(previous)problems.push(previous+' = '+item.id)
   byText.set(text,item.id)
 }
 for(const item of pool){
   const q=question(item,item.level===2?'spelling':'write',baseItems)
   for(const target of [item.en,...(item.alt??[])]){
     const primary=byText.get(normalize(target).replace(/[^a-z0-9é]/g,''))
     if(primary&&primary!==item.id)problems.push('Alternate '+primary+' = '+item.id)
     if(check(item,q,target,false)!=='correct'||check(item,q,target,true)!=='correct')problems.push('Rejected '+item.id)
   }
   const opts=pickOptions(item,baseItems)
   if(opts.length!==4||new Set(opts).size!==4||!opts.includes(item.ko))problems.push('Choices '+item.id)
 }
 expect(problems.slice(0,12)).toEqual([])
 expect(pool.filter(i=>i.level>=3).length).toBeGreaterThanOrEqual(30000)
},30000)
it('P01-02 preserves sense-specific case, glosses and stress without changing the headword identifier',()=>{
 const march=findWord('March')!
 const walk=inSense(march,'행진하다')
 expect(walk.id).toBe(march.id)
 expect(walk.en).toBe('march')
 expect(inSense(walk,'3월').en).toBe('March')
 const q=question(walk,'spelling',baseItems)
 expect(check(walk,q,'march',true)).toBe('correct')
 expect(check(walk,q,'March',true)).toBe('wrong')
 expect(check(walk,q,'March',false)).toBe('correct')
 const address=findWord('address')!
 expect(inSense(address,'다루다').ipa).not.toBe(address.ipa)
 const ask=inSense(findWord('ask')!,'요청하다')
 const meaning=question(ask,'meaning',baseItems)
 expect(check(ask,meaning,'부탁하다',false)).toBe('correct')
 expect(check(ask,meaning,'질문하다',false)).toBe('wrong')
})
it('P01 every sense carries an example and accepts only appropriate registered Korean answers',()=>{
 const issues:string[]=[]
 let senses=0
 for(const base of baseItems.filter(i=>i.senses)){
  for(const gloss of base.senses!){
   const item=inSense(base,gloss.ko)
   const q=question(item,'meaning',baseItems)
   if(!item.example||!item.exampleKo||!item.context||q.sense!==gloss.ko)issues.push(item.en+' / '+gloss.ko)
   const asGloss=(v:string)=>normalize(v).replace(/[ ~]/g,'')
   const acceptable=new Set([gloss.ko,...gloss.meanings].map(asGloss))
   for(const answer of allMeanings(base)){
     const expected=acceptable.has(asGloss(answer))?'correct':'wrong'
     if(check(item,q,answer)!==expected)issues.push(item.en+' / '+gloss.ko+' / '+answer)
   }
   const choices=pickOptions(item,baseItems)
   if(!choices.includes(gloss.ko)||choices.length!==4)issues.push(item.en+' / options')
   if(base.level===1)senses++
  }
 }
 expect(issues.slice(0,15)).toEqual([])
 expect(senses).toBeGreaterThanOrEqual(800)
 const stats=JSON.parse(readFileSync('public/data/lexicon.json','utf8'))
 expect(stats.contextual).toEqual({words:baseItems.filter(i=>i.level===1&&i.senses).length,meanings:senses})
})
it('C04, C06 limits inflected forms to the right sense and part of speech',()=>{
 const lie=findWord('lie')!
 expect(lie.variants).toBe('lies · lay · lain · lying')
 expect(inSense(lie,'거짓말하다').variants).toBe('lies · lied · lying')
 expect(inSense(lie,'거짓말').variants).toBeUndefined()
 expect(formCandidates('shone').map(i=>i.ko)).not.toContain('광을 내다')
 expect(formCandidates('shined').map(i=>i.ko)).toContain('광을 내다')
 expect(findWord('lied')?.ko).toBe('거짓말하다')
 expect(findWord('lain')?.ko).toBe('눕다')
 expect(findWord('booked')?.ko).toBe('예약하다')
 expect(findWord('wound')).toMatchObject({ko:'상처',ipa:'wund'})
 expect(formCandidates('wound').map(i=>i.ko)).toEqual(['상처','감다'])
 expect(formCandidates('gums').map(i=>i.ko)).toEqual(['잇몸'])
 expect(formCandidates('gears').map(i=>i.ko)).toEqual(['기어'])
 expect(formCandidates('marbles').map(i=>i.ko)).toEqual(['구슬'])
 expect(inSense(findWord('gum')!,'껌').variants).toBeUndefined()
 expect(inSense(findWord('gum')!,'잇몸').variants).toBe('gums')
 expect(inSense(findWord('bass')!,'베이스').ipa).toBe('beɪs')
 expect(inSense(findWord('bass')!,'농어').ipa).toBe('bæs')
 expect(inSense(findWord('bow')!,'활').ipa).toBe('boʊ')
 expect(inSense(findWord('bow')!,'인사').ipa).toBe('baʊ')
 expect(inSense(findWord('wind')!,'감다').variants).toContain('wound')
 expect(findWord('sprang')?.ko).toBe('튀어 오르다')
 expect(findWord('spring')?.variants).toBeUndefined()
 expect(formCandidates('left').map(i=>i.ko)).toEqual(expect.arrayContaining(['왼쪽의','남은','떠나다','남기다']))
 expect(formCandidates('lay').map(i=>i.en)).toEqual(expect.arrayContaining(['lay','lie']))
 expect(extractForms([['booked',''],['book',''],['lied','']])).toEqual([['book','예약하다'],['lie','거짓말하다']])
 expect(findWord('read')?.tip).toMatch(/ɹid.*ɹɛd/)
})
it('C02, C06 every verb in the built-in patterns can be looked up in all five forms',()=>{
 const issues:string[]=[]
 const verbs=readFileSync('content/verb-en.txt','utf8').split(/\r?\n/).filter(s=>s&&!s.startsWith('#'))
 for(const row of verbs){
   const [lemma,...forms]=row.split(' ')
   for(const form of [lemma,...forms]){
     if(!formCandidates(form).some(i=>i.en.toLowerCase()===lemma&&i.pos==='동사'))issues.push(lemma+' / '+form)
   }
 }
 expect(issues).toEqual([])
})
it('F04, C06 understands known objects inside separable phrasal verbs and preserves the object',()=>{
 const inspect=(en:string)=>wordLinks({id:'user-example',en,ko:'',level:4,grade:1,topic:'일상'})
 for(const {phrase,gloss,noun} of separableRules){
  const [verb,particle]=phrase.split(' ')
  const en=[verb==='try'?'tried':verb,noun,particle].join(' ')
  const match=expressionAt(en.split(' '),0)
  expect(match?.separated,en).toBe(true)
  expect(match?.entry.en,en).toBe(phrase)
  if(gloss)expect(match?.entry.senses?.some(s=>s.ko===gloss),en).toBe(true)
 }
 expect(expressionAt(['try','it','on'],0)?.entry.en).toBe('try it on')
 expect(inspect('The rocket is taking off.').find(l=>l.item.en==='take off')?.item.ko).toBe('이륙하다')
 expect(inspect('Please take your coat off.').find(l=>l.item.en==='take off')?.item.ko).toBe('벗다')
 expect(inspect('She took Friday off.').find(l=>l.item.en==='take off')?.item.ko).toBe('쉬다')
 expect(inspect('He took it off.').find(l=>l.item.en==='take off')?.ambiguous).toBe(true)
 expect(inspect('They put on a play.').find(l=>l.item.en==='put on')?.item.ko).toBe('공연하다')
 expect(inspect('Take the trash out.').find(l=>l.item.en==='take out')?.item.ko).toBe('내다 버리다')
 const sound=inspect('Please turn the music down.')
 expect(sound.find(l=>l.item.en==='turn down')?.item.ko).toBe('낮추다')
 expect(sound.some(l=>l.token==='music')).toBe(true)
 expect(inspect('She turned the offer down.').find(l=>l.item.en==='turn down')?.item.ko).toBe('거절하다')
 expect(inspect('Turn it down.').find(l=>l.item.en==='turn down')?.ambiguous).toBe(true)
 expect(inspect('The talks broke down.').find(l=>l.item.en==='break down')?.item.ko).toBe('결렬되다')
 expect(inspect('The bus broke down.').find(l=>l.item.en==='break down')?.item.ko).toBe('고장 나다')
 expect(inspect('I wrote it down.').find(l=>l.item.en==='write down')?.token).toBe('wrote it down')
 expect(inspect('The dog woke me up.').find(l=>l.item.en==='wake up')?.item.ko).toBe('깨우다')
 expect(inspect('I woke up early.').find(l=>l.item.en==='wake up')?.item.ko).toBe('잠에서 깨다')
 const goal=inspect('I set that goal aside for now.')
 expect(goal.find(l=>l.item.en==='set aside')?.item.ko).toBe('잠시 제쳐 두다')
 expect(goal.some(l=>l.token==='goal')).toBe(true)
 expect(goal.some(l=>l.token==='aside')).toBe(false)
 const sister=inspect('I picked my sister up after class.')
 expect(sister.find(l=>l.item.en==='pick up')?.item.ko).toBe('데리러 가다')
 expect(sister.some(l=>l.token==='sister')).toBe(true)
 expect(inspect('Pick it up.').find(l=>l.item.en==='pick up')?.ambiguous).toBe(true)
 expect(inspect('She picked the trash up.').find(l=>l.item.en==='pick up')?.item.ko).toBe('줍다')
 expect(inspect('They picked flowers up on the hill.').some(l=>l.item.en==='pick up')).toBe(false)
 expect(inspect('I turn it on and turn it off.').filter(l=>l.item.level===2).map(l=>l.item.en)).toEqual(['turn on','turn off'])
 const entry=baseItems.find(i=>i.en==='set aside'&&i.level===2)!
 expect(exampleRuns({...entry,example:'She set the money aside on Friday.'}).filter(r=>r.kind==='focus').map(r=>r.text)).toEqual(['set','aside'])
 expect(maskedExample({...entry,example:'She set the money aside on Friday.'})).toBe('She _____ on Friday.')
})

it('F04 explains hyphenated measurements and keeps their digits in the original input',()=>{
 const en='It is a 10-minute walk to my fifth-floor apartment.'
 expect(notation(en)).toEqual([{short:'10-minute',long:'10분'},{short:'fifth-floor',long:'5층에 있는'}])
 const row={id:'manual',en,ko:'',level:4,grade:3,topic:'일상'}
 expect(wordLinks(row).filter(l=>l.grammar).map(l=>[l.token,l.grammar])).toEqual([['10-minute','복합 형용사'],['fifth-floor','복합 형용사']])
 expect(tokensOf('A “20-minute” call. A (21st-floor) view.')).toEqual(['A','20-minute','call','A','21st-floor','view'])
 expect(notation('A two-day stay and a two-day trip.')).toHaveLength(1)
 expect(notation('We have 20 minutes.')).toHaveLength(0)
 for(const query of ['하이픈','복합 형용사','two-bedroom','twenty-first-floor','15-minute'])expect(searchGrammar(query)[0][0],query).toBe('복합 형용사')
})
it('F04 checks each reviewed verb in every exercise built from the same frame',()=>{
 const seen=new Set<string>(),errors:string[]=[]
 let count=0
 for(const item of baseItems){
  const pattern=item.pattern
  if(!pattern)continue
  const rules=patternRules.get(pattern)
  if(!rules)continue
  seen.add(pattern)
  const links=wordLinks(item)
  const tokens=tokensOf(item.en).map(w=>w.toLowerCase())
  for(const [word,{lemma,gloss}] of rules){
   const found=links.some(l=>!l.grammar&&!l.ambiguous&&l.token.toLowerCase()===word&&l.item.en===lemma&&l.item.ko===gloss)
   if(!found||tokens.filter(w=>w===word).length!==1)errors.push(item.id+' / '+word+' / '+gloss)
   count++
  }
 }
 expect([...patternRules.keys()].filter(key=>!seen.has(key))).toEqual([])
 expect(errors.slice(0,12)).toEqual([])
 expect(count).toBeGreaterThanOrEqual(3000)
},30000)
// Both F04 sweeps walk the full lesson set, including retained editions.
// Keep their budget separate from the default timeout for one lookup.
it('F04 selects the reviewed meaning only in its own lesson phrase',()=>{
 const seen=new Set<string>(),errors=new Set<string>()
 let count=0
 for(const item of baseItems){
  if(!item.slot)continue
  const rules=slotRules.get(item.slot)
  if(!rules)continue
  const tokens=tokensOf(item.en).map(t=>t.toLowerCase())
  const links=wordLinks(item)
  for(const [word,{lemma,gloss}] of rules){
   const key=item.slot+' '+word
   if(tokens.filter(t=>t===word).length>1)continue
   // A revised prompt may replace a word from the original slot. In that
   // case the old link must still work and the replacement must be checked.
   if(!tokens.includes(word)){
    const earlier=issuedEdition(item,{})
    const retained=wordLinks(earlier).some(l=>!l.grammar&&!l.ambiguous&&l.token.toLowerCase()===word&&l.item.en===lemma&&l.item.ko===gloss)
    const replacement=links.some(l=>!l.grammar&&!l.ambiguous&&l.item.ko===gloss&&!tokensOf(earlier.en).includes(l.token))
    if(earlier===item||!retained||!replacement)errors.add(key+' / '+item.id+' / missing replacement')
    continue
   }
   seen.add(key)
   if(!links.some(l=>!l.grammar&&!l.ambiguous&&l.token.toLowerCase()===word&&l.item.en===lemma&&l.item.ko===gloss))errors.add(key+' '+gloss+' / '+item.pattern)
   count++
  }
 }
 for(const [slot,rules] of slotRules)for(const word of rules.keys())if(!seen.has(slot+' '+word))errors.add(slot+' '+word+' missing')
 expect([...errors].slice(0,20)).toEqual([])
 expect(count).toBeGreaterThan(5000)
 const fan=baseItems.find(i=>i.slot==='shop-fan')!
 const reading=(item:Item)=>wordLinks(item).filter(l=>l.token.toLowerCase()==='fan').map(l=>l.ambiguous?'?':l.item.ko)
 expect(reading(fan)).toEqual(['선풍기'])
 expect(reading({...fan,en:'This fan is here.',id:'user-example'})).toEqual(['?'])
 expect(reading({...fan,en:'This fan is for that fan.'})).toEqual(['?'])
},30000)
it('F04 links auxiliary constructions to the grammar of this sentence and keeps the main verb',()=>{
 const inspect=(en:string)=>wordLinks({id:'user-example',en,ko:'',level:4,grade:1,topic:'일상'})
 for(const [line,token,grammar,verb] of [
  ['Has anyone proofread the draft yet?', 'Has anyone proofread','현재완료','proofread'],
  ['How long has our flight been delayed?','has our flight been delayed','완료 수동태','delay'],
  ['Has the meeting been canceled?', 'Has the meeting been canceled','완료 수동태','cancel'],
  ['Does the airfare include a checked bag?', 'Does the airfare include','일반동사 의문문','include'],
  ['Does the nightly rate include breakfast?', 'Does the nightly rate include','일반동사 의문문','include'],
  ['Does this car take diesel?', 'Does this car take','일반동사 의문문','take'],
  ['Does oat milk cost extra?', 'Does oat milk cost','일반동사 의문문','cost'],
  ['Do they milk the cows?', 'Do they milk','일반동사 의문문','milk'],
  ['Is he topping the soup with cheese?', 'Is he topping','현재진행형','top'],
  ['Her hobbies are gardening and photography.','are gardening','동명사','gardening'],
  ['What time does boarding start?', 'does boarding start','일반동사 의문문','start'],
  ['Did your friends arrive?', 'Did your friends arrive','일반동사 의문문','arrive'],
  ['Are photos allowed inside?', 'Are photos allowed','수동태','allow'],
  ['Are we allowed inside?', 'Are we allowed','수동태','allow'],
  ['Is the bus moving toward us?', 'Is the bus moving','현재진행형','move'],
  ['Was your sister waiting?', 'Was your sister waiting','과거진행형','wait'],
  ['I had experienced back pain.', 'had experienced','과거완료','experience'],
  ['What helped me most was having a friend.', 'was having','동명사','have'],
  ['The bus has stopped.','has stopped','현재완료','stop'],
  ["I've already sent it.","I've already sent",'현재완료','send'],
  ['A chick has just hatched.','has just hatched','현재완료','hatch'],
  ['They had already left.','had already left','과거완료','leave'],
  ['A bird is flying.','is flying','현재진행형','fly'],
  ["I'm waiting for a friend.","I'm waiting",'현재진행형','wait'],
  ['We were listening.','were listening','과거진행형','listen'],
  ['I have been waiting.','have been waiting','현재완료진행','wait'],
  ['The box is being weighed.','is being weighed','진행 수동태','weigh'],
  ['The meeting has been canceled.','has been canceled','완료 수동태','cancel'],
  ['They had been walking for an hour.','had been walking','과거완료진행','walk'],
  ['How long have you been feeling sick?','have you been feeling','현재완료진행','feel'],
  ['I hate having to leave.','having to leave','의무와 필요','leave'],
  ['We have yet to finish.','have yet to finish','아직 하지 않은 일','finish'],
  ['Having tried it, I changed my mind.','Having tried','완료 분사구문','try'],
  ['I have to leave.','have to leave','의무와 필요','leave'],
  ['We would probably have left.','would probably have left','과거에 대한 가정','leave'],
  ['They might never have met.','might never have met','과거의 가능성','meet'],
  ["I could've waited.","could've waited",'과거의 가능성','wait'],
  ['She will have finished by noon.','will have finished','미래완료','finish'],
  ['Did you wash the dishes?','Did you wash','일반동사 의문문','wash'],
  ["I didn't lock it.","didn't lock",'일반동사 부정문','lock'],
  ["Don't forget your bag.","Don't forget",'명령문','forget'],
  ['What I enjoy most about being a teacher is meeting people.','is meeting','동명사','meet'],
  ['What I enjoy most is meeting people.','is meeting','동명사','meet'],
  ['Have you ever seen a whale?','Have you ever seen','경험을 묻는 현재완료','see'],
 ]){
  const links=inspect(line)
  expect(links.filter(l=>l.grammar).map(l=>[l.token,l.grammar]),line).toEqual([[token,grammar]])
  expect(links.some(l=>!l.grammar&&(l.item.en===verb||l.choices?.some(i=>i.en===verb))),line).toBe(true)
 }
 for(const line of ['I have a dog.','They have fried chicken.','They have mixed feelings.','Do your homework.','Do the dishes now.','Have the tickets ready.','Is my ticket still valid?','This movie is exciting.','She is happy.','The screen is cracked.','I had enough money.']){
  expect(inspect(line).some(l=>!!l.grammar),line).toBe(false)
 }
 const condition=inspect('Had we known, we could have left sooner.')
 expect(condition.filter(l=>l.grammar).map(l=>[l.token,l.grammar])).toEqual([['Had we known','가정법 도치'],['could have left','과거의 가능성']])
 const doTwice=inspect('What do you do?')
 expect(doTwice.map(l=>l.grammar??l.item.en)).toContain('일반동사 의문문')
 expect(doTwice.some(l=>l.item.en==='do'&&!l.grammar)).toBe(true)
 const delay=inspect('How long has our flight been delayed?')
 expect(delay.some(l=>l.token==='flight'&&!l.grammar)).toBe(true)
 expect(delay.some(l=>l.token==='been')).toBe(false)
 for(const line of ['I have to leave.','We have yet to finish.','I am going to call her.']){
  expect(inspect(line).some(l=>l.token==='to'),line).toBe(false)
 }
 for(const line of ['Is there a safe?','Are there any seats?']){
  const links=inspect(line)
  expect(links.filter(l=>l.grammar).map(l=>l.grammar),line).toEqual(['존재 표현'])
  expect(links.some(l=>l.token==='there'),line).toBe(false)
 }
})
it('F04 distinguishes actions, destinations, takeout and past habits without hiding the main verb',()=>{
 const inspect=(en:string)=>wordLinks({id:'user-grammar',en,ko:'',topic:'일상',level:5,grade:3})
 const grammar=(en:string)=>inspect(en).filter(l=>l.grammar).map(l=>[l.token,l.grammar])
 for(const [line,token,verb] of [
  ['We need to pay now.','to pay','pay'],
  ['I want to go.','to go','go'],
  ['We have a chance to go.','to go','go'],
  ['I try to really listen.','to really listen','listen'],
  ['I plan to work tomorrow.','to work','work'],
  ['She ran to catch a flight.','to catch','catch'],
  ['I need to account for the cost.','to account for','account for'],
  ['Try to sum up the discussion.','to sum up','sum up']
 ]){
  const links=inspect(line)
  expect(grammar(line),line).toEqual([[token,'부정사']])
  expect(links.some(l=>!l.grammar&&l.item.en===verb),line).toBe(true)
  expect(links.some(l=>l.item.en==='to'&&!l.grammar),line).toBe(false)
 }
 for(const line of ['I bike to work.','I go to school.','We drove to the airport.','Access to affordable housing matters.','I listen to music.','We read it from start to finish.']){
  const links=inspect(line)
  expect(links.some(l=>!l.grammar&&l.item.en==='to'),line).toBe(true)
  expect(links.some(l=>l.grammar==='부정사'),line).toBe(false)
 }
 // The fixed reading of “Access to” covers the preposition. Keep checking
 // that “clean” after it is an adjective and no infinitive appears.
 for(const topic of ['clean water','fresh food','sports facilities','public transportation','language services']){
  const line='Access to '+topic+' matters.'
  expect(grammar(line),line).toEqual([])
  expect(notation(line),line).toContainEqual({short:'Access to',long:'~을 이용할 수 있는 여건'})
  expect(inspect(line).some(l=>l.item.en==='to'),line).toBe(false)
 }
 expect(inspect('Access to clean water matters.').find(l=>l.token==='clean')?.item.pos).toBe('형용사')
 expect(grammar('Are we allowed to park here?')).toEqual([['Are we allowed','수동태'],['to park','부정사']])
 expect(grammar('I used to drive.')).toEqual([['used to drive','예전의 습관과 상태']])
 expect(grammar('My father used to live here.')).toEqual([['used to live','예전의 습관과 상태']])
 expect(grammar('I used to.')).toEqual([['used to','예전의 습관과 상태']])
 expect(grammar("I'm used to driving.")).toEqual([["I'm used to",'익숙해지는 과정']])
 expect(grammar('This knife is used to slice bread.')).toEqual([['is used','수동태'],['to slice','부정사']])
 expect(grammar("What's your favorite pizza topping?")).toEqual([])
 for(const [line,token,ko] of [
  ["What's your favorite pizza topping?",'topping','토핑'],
  ['Does oat milk cost extra?','milk','우유'],
  ['Do they milk the cows?','milk','젖을 짜다'],
  ['Her hobbies are gardening and photography.','gardening','정원 가꾸기'],
 ])expect(inspect(line).find(l=>l.token===token&&!l.grammar)?.item.ko,line).toBe(ko)
 expect(grammar('I am going to work.')).toEqual([['am going','현재진행형']])
 expect(grammar('I am going to visit them.')).toEqual([['am going to','미래 표현']])
 expect(inspect('I am going to visit them.').map(l=>l.token)).not.toContain('going')
 for(const line of ['Can I get this to go?','To go, please.','Can I get a hot chocolate to go?']){
  expect(inspect(line).some(l=>l.item.en==='to go'&&l.item.ko==='포장해서'),line).toBe(true)
 }
 const orders=baseItems.filter(i=>i.pattern==='menu-to-go')
 expect(orders.length).toBeGreaterThan(75)
 for(const order of orders)expect(wordLinks(order).some(l=>l.item.en.endsWith('to go')&&!l.grammar),order.en).toBe(true)
 expect(inspect('She summed it up.').some(l=>l.item.en==='sum up'&&l.token==='summed it up')).toBe(true)
 expect(inspect('We will be able to help.').some(l=>l.item.en==='be able to')).toBe(true)
})

it('F04, C06 reads common phrases in context without turning directions or times into idioms',()=>{
 const inspect=(en:string)=>wordLinks({id:'user-expression',en,ko:'',topic:'일상',level:6,grade:3})
 for(const [sentence,form,meaning] of [
  ['I bike to work.','work','직장'],
  ['I plan to work tomorrow.','work','일하다'],
  ['We have a lot of work today.','work','일'],
  ['This is a cooking class.','cooking class','요리 수업'],
  ['Public opinion has changed.','Public opinion','여론'],
  ['I woke up with a slight chill.','chill','오한'],
  ['We stayed home.','home','집에'],
  ['They went home.','home','집으로'],
  ['They were at home.','home','집'],
  ['This road leads to the station.','leads','이어지다'],
  ['A lack of sleep can lead to mistakes.','lead','초래하다'],
  ['Will you show the new students around?','show the new students around','곳곳을 안내하다'],
  ['The deadline was brought forward.','brought forward','앞당기다'],
  ['Can you bring the meeting forward?','bring the meeting forward','앞당기다'],
  ['I woke up with heartburn this morning.','woke up','잠에서 깨다'],
  ['The argument rests on an assumption.','rests on','~에 근거하다'],
  ['We looked through our old photos.','looked through','훑어보다'],
  ['Is there a spot on the tour?','spot','빈자리'],
  ['Show me the spot where it hurts.','spot','부위'],
  ['An urgent assignment came up.','came up','생기다'],
  ['Your name came up during the meeting.','came up','언급되다'],
  ['A higher price came up at the register.','came up','표시되다'],
  ['We need a full refund.','full refund','전액 환불'],
  ['Could you turn this laptop on?','turn this laptop on','켜다'],
  ['The rain turned into snow.','turned into','~로 변하다'],
  ['It turned out the store was closed.','turned out','~로 밝혀지다'],
  ['Turn into the street.','Turn','방향을 바꾸다'],
  ['My sister turned forty.','turned','~살이 되다'],
  ['I turned the key.','turned','돌리다'],
  ['One mistake can cost you the game.','cost','잃게 하다'],
  ['How much did this shirt actually cost?','cost','비용이 들다'],
  ['She asked if we could meet on Friday.','could','~할 수 있는지'],
  ['Could you send me the file?','Could','해 주시겠어요'],
  ['I have known her ever since.','ever since','그때부터 줄곧'],
  ['I joined the study group.','study group','스터디 모임'],
  ['Can we take a guided tour?','guided tour','가이드 투어'],
  ["I'd love to play tennis.","I'd love to",'정말 ~하고 싶다'],
  ['Do it on your own.','on your own','혼자서'],
  ['We no longer live here.','no longer','더 이상 ~않다'],
  ['The box is at the end of the hall.','at the end of','~의 끝에'],
  ['Please reply by the end of the week.','by the end of','~이 끝날 때까지'],
 ]){
  expect.soft(inspect(sentence).filter(l=>!l.ambiguous&&!l.grammar&&l.token===form).map(l=>l.item.ko),sentence).toContain(meaning)
 }
 for(const [sentence,phrase] of [
  ['I looked through the window.','look through'],
  ['I stuck my head out the window.','head out'],
  ['You can rest on the couch.','rest on'],
  ['It will take no longer than an hour.','no longer'],
  ['I tried it on my own phone.','on my own'],
  ['Please turn out the lights.','turn out'],
  ['Turn into the driveway.','turn into'],
 ]){
  expect(inspect(sentence).some(l=>l.item.en===phrase),sentence).toBe(false)
 }
 const lead=findWord('lead')!
 expect(inSense(lead,'납').ipa).toBe('lɛd')
 expect(inSense(lead,'이어지다').ipa).toBe('lid')
 expect(inSense(lead,'초래하다').ipa).toBe('lid')
 for(const item of baseItems.filter(i=>i.slot==='book-castle'||i.slot==='book-mountain')){
  const key=item.slot==='book-castle'?'guided tour':'guided'
  expect(wordLinks(item).some(l=>l.item.en===key&&!l.ambiguous),item.id).toBe(true)
 }
})
it('F04 opens the correct lemma in recurring contexts without guessing an unresolved sense',()=>{
 const word=(en:string,raw:string)=>wordLinks({id:'user-example',en,ko:'',level:4,grade:1,topic:'일상'}).filter(w=>w.token===raw&&!w.ambiguous).map(w=>w.item.ko)
 for(const {lemma,gloss} of cueEntries){
  const registered=lemma.includes(' ')?baseItems.find(i=>i.en===lemma)?.senses?.some(s=>s.ko===gloss):
   formCandidates(lemma).some(i=>i.en.toLowerCase()===lemma&&i.ko===gloss)
  expect(registered,lemma+' '+gloss).toBe(true)
 }
 expect(word('They met in their twenties.', 'twenties')).toEqual(['20대'])
 expect(word('They met in the twenties.', 'twenties')).toEqual(['20년대'])
 expect(word('She is in her mid-thirties.', 'mid-thirties')).toEqual(['30대'])
 expect(word('He is in his early 30s.', '30s')).toEqual(['30대'])
 expect(word("Jazz in the '30s.", '30s')).toEqual(['30년대'])
 expect(word('Temperatures reached the thirties.', 'thirties')).toEqual(['30도대'])
 expect(word('The water temperature is in the high 70s.', '70s')).toEqual(['70도대'])
 expect(word('Set a 30s timer.','30s')).toEqual([])
 expect(word('The forties.', 'forties')).toEqual(['40년대'])
 expect(notation('Born in the 1990s.')).toContainEqual({short:'1990s',long:'1990년대'})
 expect(word('I need a 6-digit code.', 'code')).toEqual(['번호'])
 expect(word('I found a four-leaf clover.', 'four-leaf clover')).toEqual(['네잎클로버'])
 expect(word('The match ended in a draw.', 'draw')).toEqual(['무승부'])
 expect(word('My sister draws portraits.', 'draws')).toEqual(['그리다'])
 expect(word('We drew a crowd.', 'drew')).toEqual(['끌다'])
 expect(word('I love this fan.', 'fan')).toEqual([])
 expect(word('Turn on the fan.', 'fan')).toEqual(['선풍기'])
 expect(word("I'm a soccer fan.", 'fan')).toEqual(['팬'])
 expect(word('The ball hit the net.', 'net')).toEqual(['그물'])
 expect(word('They named her captain.', 'named')).toEqual(['선정하다'])
 expect(word('The striker was offside.', 'striker')).toEqual(['공격수'])
 expect(word('We made it to the final.', 'final')).toEqual(['결승전'])
 expect(word('She passed the ball to me.', 'passed')).toEqual(['패스하다'])
 expect(word('We bought a day pass.', 'pass')).toEqual(['이용권'])
 expect(word('The mountain pass is closed.', 'pass')).toEqual(['고개'])
 expect(word('He batted first.', 'batted')).toEqual(['타석에 서다'])
 expect(word('Our team took the lead.', 'took the lead')).toEqual(['선두에 나서다'])
 expect(word('We warmed up before the race.', 'warmed up')).toEqual(['몸을 풀다'])
 expect(word('We had a warm-up.', 'warm-up')).toEqual(['준비 운동'])
 expect(word('We ordered a side of rice.', 'side')).toEqual(['곁들임 요리'])
 expect(word('She works in sales.', 'sales')).toEqual(['영업'])
 expect(word('He made a living as an artist.', 'made a living')).toEqual(['생계를 꾸리다'])
 expect(word('I bought a picture frame.', 'picture frame')).toEqual(['액자'])
 expect(word('Where is the remote control?', 'remote control')).toEqual(['리모컨'])
 expect(word('We caught a bass in the lake.', 'bass')).toEqual(['농어'])
 expect(word('My sister plays bass.', 'bass')).toEqual(['베이스'])
 expect(word('Turn down the bass.', 'bass')).toEqual(['저음'])
 expect(word('I play the accordion.', 'play')).toEqual(['연주하다'])
 expect(word('He plays the villain in the film.', 'plays')).toEqual(['연기하다'])
 expect(word('We met after the play.', 'play')).toEqual(['연극'])
 expect(word('He shot an arrow.', 'shot')).toEqual(['쏘다'])
 expect(word('We shot the last scene at night.', 'shot')).toEqual(['촬영하다'])
 expect(word('I got a flu shot.', 'shot')).toEqual(['주사'])
 expect(word('Give it a shot.', 'shot')).toEqual(['시도'])
 expect(word('We saw a musical.', 'musical')).toEqual(['뮤지컬'])
 expect(word('They have musical talent.', 'musical')).toEqual(['음악의'])
 expect(word('I want to dance.', 'dance')).toEqual(['춤추다'])
 expect(word('I like that dance.', 'dance')).toEqual(['춤'])
 expect(word('The cast took a bow.', 'bow')).toEqual(['인사'])
 expect(word('She tied the ribbon in a bow.', 'bow')).toEqual(['나비매듭'])
 expect(word('He is holding a bow.', 'bow')).toEqual(['활'])
 expect(word('We saw the bow of the ship.', 'bow')).toEqual(['뱃머리'])
 expect(word('I found a shiny beetle.', 'found')).toEqual(['찾다'])
 expect(word('The students want to found a club.', 'found')).toEqual(['설립하다'])
 expect(word('They founded a club.', 'founded')).toEqual(['설립하다'])
 expect(word('I found it useful.', 'found')).toEqual(['여기다'])
 expect(word('Her gums hurt.', 'gums')).toEqual(['잇몸'])
 expect(word('He works at a construction site.', 'site')).toEqual(['현장'])
 expect(word('We had lunch at the dining table.', 'dining table')).toEqual(['식탁'])
 expect(word('It is a twenty-minute walk to the station.', 'walk')).toEqual(['걸어서 가는 거리'])
 expect(word('It is a 15-minute walk.', 'walk')).toEqual(['걸어서 가는 거리'])
 expect(word('They pointed out that my points were about to expire.', 'points')).toEqual(['적립 포인트'])
 expect(word('They pointed out that my points were about to expire.', 'pointed out')).toEqual(['짚어 주다'])
 expect(word('The kite has a pointed tail.', 'pointed')).toEqual(['끝이 뾰족한'])
 expect(word('Mark the point where the lines meet.', 'point')).toEqual(['도형의 점'])
 expect(word('Our team won by one point.', 'point')).toEqual(['점'])
 expect(word('The web page takes a long time to load.', 'load')).toEqual(['불러오다'])
 expect(word('Could you help me load the truck?', 'load')).toEqual(['싣다'])
 expect(word('She placed the ring upon the table.', 'placed')).toEqual(['놓다'])
 expect(word('Can we place an order?', 'place')).toEqual(['주문하다'])
 expect(word('The policy places a burden on small stores.', 'places')).toEqual(['부과하다'])
 expect(word('It takes a few seconds.', 'seconds')).toEqual(['초'])
 expect(word('Please connect the second monitor.', 'second')).toEqual(['두 번째'])
 expect(word('The judge handed down a sentence.', 'handed down')).toEqual(['선고하다'])
 expect(word('She handed the watch down to me.', 'handed the watch down')).toEqual(['물려주다'])
 expect(word('We waited in line for tickets.', 'waited in line')).toEqual(['줄 서서 기다리다'])
 expect(word('What line of work are you in?', 'line of work')).toEqual(['직종'])
 expect(word('I forgot the first line of the song.', 'line')).toEqual(['한 줄'])
 expect(word('A city official confirmed the news.', 'official')).toEqual(['공무원'])
 expect(word('Here is the official answer.', 'official')).toEqual(['공식적인'])
 expect(word('We walk to the station.', 'walk')).toEqual(['걷다'])
 expect(word('We went for a walk in the park.', 'went for a walk')).toEqual(['산책하러 가다'])
 expect(word('We took a short walk in the park.', 'walk')).toEqual(['산책'])
 expect(word('The house has a red roof.', 'has')).toEqual(['갖추다'])
 expect(word('The tap is leaking.', 'leaking')).toEqual(['새다'])
 expect(word('Could you walk me through the process?', 'walk me through')).toEqual(['나에게 차근차근 설명하다'])
 expect(word('When will I get my deposit back?', 'deposit')).toEqual(['보증금'])
 expect(word('When will I get my deposit back?', 'get my deposit back')).toEqual(['되찾다'])
 expect(word('Can I deposit this check?', 'deposit')).toEqual(['입금하다'])
 expect(word('The deposit was nonrefundable.', 'deposit')).toEqual(['예약금'])
 expect(word('I made a deposit at the bank.', 'deposit')).toEqual(['예금'])
 expect(word('Can we get our security deposit back?', 'get our security deposit back')).toEqual(['되찾다'])
 expect(word('Can we get our security deposit back?', 'security deposit')).toEqual(['보증금'])
 expect(word('Could you turn the air conditioner down?', 'turn the air conditioner down')).toEqual(['낮추다'])
 expect(word('Could you turn the air conditioner down?', 'air conditioner')).toEqual(['에어컨'])
 expect(word('When did you move out of the dorm?', 'move out of')).toEqual(['~에서 이사 나가다'])
 expect(word('Please move out of the way.', 'move out of')).toEqual(['~에서 벗어나다'])
 expect(word('We moved into a new apartment.', 'moved into')).toEqual(['~에 이사하다'])
 expect(word('The company moved into new markets.', 'moved into')).toEqual(['~에 진출하다'])
 expect(word('We moved into the shade.', 'moved into')).toEqual(['~로 이동하다'])
 expect(word('We mopped the floor.', 'floor')).toEqual(['바닥'])
 expect(word('On the first floor.', 'floor')).toEqual(['층'])
 expect(word('I found a job listing.', 'listing')).toEqual(['채용 공고'])
 expect(word('The apartment listing is online.', 'listing')).toEqual(['매물 정보'])
 expect(word('We scrubbed the sink.', 'scrubbed')).toEqual(['문질러 닦다'])
 expect(word('I saw it in the listing.', 'listing')).toEqual([])
 expect(word('Pour the batter into the pan.', 'batter')).toEqual(['묽은 반죽'])
 expect(word('The batter hit a home run.', 'batter')).toEqual(['타자'])
 expect(word('I ordered a pitcher of water.', 'pitcher')).toEqual(['물주전자'])
 expect(word('The pitcher threw the ball.', 'pitcher')).toEqual(['투수'])
 expect(word('Roll the dice.', 'dice')).toEqual(['주사위'])
 expect(word('Dice the onion.', 'Dice')).toEqual(['깍둑썰기하다'])
 expect(word('Two servings of pasta.', 'servings')).toEqual(['일 인분'])
 expect(word('We are serving breakfast.', 'serving')).toEqual(['제공하다'])
 expect(word('Serve your community.', 'Serve')).toEqual(['봉사하다'])
 expect(word('The picture is clear.', 'clear')).toEqual(['선명한'])
 expect(word('Can I have an entrée?', 'entrée')).toEqual(['주 요리'])
 expect(word('I sipped my tea.', 'sipped')).toEqual(['한 모금 마시다'])
 expect(word('The cookies are chewier.', 'chewier')).toEqual(['쫄깃한'])
 expect(word('He saw the pitcher.', 'pitcher')).toEqual([])
 expect(word('Take the bus to school.', 'Take')).toEqual(['타다'])
 expect(word('Take an umbrella with you.', 'Take')).toEqual(['가져가다'])
 expect(word('I take my camera everywhere.', 'take')).toEqual(['가져가다'])
 expect(word('I took a picture of the sign.', 'took')).toEqual(['사진을 찍다'])
 expect(word('How long does it take?', 'take')).toEqual(['걸리다'])
 expect(word('Take your time.', 'Take')).toEqual(['시간을 들이다'])
 expect(word('We took a short break.', 'took a short break')).toEqual(['잠깐 쉬다'])
 expect(word('Can you take my old one away?', 'take my old one away')).toEqual(['치우다'])
 expect(word('Can you take it?', 'take')).toEqual([])
 expect(word('I have a bike.', 'have')).toEqual(['가지다'])
 expect(word('I have a headache.', 'have')).toEqual(['증상이 있다'])
 expect(word('I have lunch at noon.', 'have')).toEqual(['먹다'])
 expect(word("I'll have an iced latte.", 'have')).toEqual(['주문하다'])
 expect(word('Do you have this in blue?', 'have')).toEqual(['취급하다'])
 expect(word('We had time to talk.', 'had time')).toEqual(['시간이 있다'])
 expect(word('I had trouble finding it.', 'had trouble')).toEqual(['어려움을 겪다'])
 expect(word('Do you have it?', 'have')).toEqual([])
 expect(word('I got home early.', 'got home')).toEqual(['집에 도착하다'])
 expect(word('Can I get my money back?', 'get my money back')).toEqual(['되찾다'])
 expect(word('Can I get my money back?', 'money')).toEqual(['돈'])
 expect(word('Did you get my message?', 'get')).toEqual(['받다'])
 expect(word("I'm getting used to the weather.", 'getting used to')).toEqual(['~에 익숙해지다'])
 expect(word('When do you get to the station?', 'get')).toEqual(['도착하다'])
 expect(word('I get nervous before a test.', 'get')).toEqual(['~해지다'])
 expect(word('Can you get everyone to sit down?', 'get')).toEqual(['~하게 하다'])
 expect(word('I got it.', 'got')).toEqual([])
 expect(word('I get it.', 'get')).toEqual(['이해하다'])
 expect(word('Look up at the stars.', 'Look up')).toEqual([])
 expect(word('Look up at the stars.', 'Look')).toEqual(['바라보다'])
 expect(word('Look up the word in the dictionary.', 'Look up')).toEqual(['찾아보다'])
 expect(word('Can I pet your dog?', 'pet')).toEqual(['쓰다듬다'])
 expect(word('My first pet was a rabbit.', 'pet')).toEqual(['반려동물'])
 expect(word('A dog is a domestic animal.', 'domestic')).toEqual(['가축으로 기르는'])
 expect(word('The domestic flight was canceled.', 'domestic')).toEqual(['국내의'])
 expect(word('I groom my dog in the yard.', 'groom')).toEqual(['털을 손질하다'])
 expect(word('The bride and groom danced.', 'groom')).toEqual(['신랑'])
 expect(word('Many birds migrate south.', 'migrate')).toEqual(['이동하다'])
 expect(word('We plan to migrate our files.', 'migrate')).toEqual(['옮기다'])
 expect(word('What breed is your dog?', 'breed')).toEqual(['품종'])
 expect(word('They breed.', 'breed')).toEqual([])
 expect(word('The birds breed here.', 'breed')).toEqual(['번식하다'])
 expect(word('The birds breed in spring.', 'breed')).toEqual(['번식하다'])
 expect(word('Farmers breed horses.', 'breed')).toEqual(['사육하다'])
 expect(word('The bus is at the stop.','stop')).toEqual(['정류장'])
 expect(word('The bus has stopped.','stopped')).toEqual(['멈추다'])
 expect(word("Let's stop at the store.",'stop')).toEqual(['들르다'])
 expect(word('Steam rose from my cup.','Steam')).toEqual(['증기'])
 expect(word('We steam the vegetables.','steam')).toEqual(['찌다'])
 expect(word('A satellite is in space.','space')).toEqual(['우주'])
 expect(word('We need more space.','space')).toEqual(['공간'])
 expect(word('You look happy.','look')).toEqual(['~해 보이다'])
 expect(word('Look at the stars.','Look')).toEqual(['바라보다'])
 expect(word('The waves are breaking.','breaking')).toEqual(['부서지다'])
 expect(word('The chick is breaking out of its shell.','breaking out of')).toEqual(['~을 깨고 나오다'])
 expect(word('A suitcase sits on the conveyor belt.','sits')).toEqual(['놓여 있다'])
 expect(word('A white rabbit is sitting on the grass.','sitting')).toEqual(['앉다'])
 expect(word('I see a baby chicken.','chicken')).toEqual(['닭'])
 expect(word('I had chicken curry.','chicken')).toEqual(['닭고기'])
 expect(word('Two ducklings are swimming in the pond.','swimming')).toEqual(['수영하다'])
 expect(word('I see a tennis racquet.','racquet')).toEqual(['라켓'])
 expect(word('There are two racquets.','racquets')).toEqual(['라켓'])
 expect(word('A bolt of lightning hits the tower.','bolt')).toEqual(['번개 한 줄기'])
 expect(word('Tighten the bolt.','bolt')).toEqual(['볼트'])
 expect(word('A suitcase is on a baggage carousel.','carousel')).toEqual(['수하물 컨베이어'])
 expect(word('We rode the carousel.','carousel')).toEqual(['회전목마'])
 expect(word('A chick is coming out of an egg.','egg')).toEqual(['알'])
 expect(word('I see two white eggs.','eggs')).toEqual(['달걀'])
 expect(word('The soup is bubbling.','bubbling')).toEqual(['보글보글 끓다'])
 expect(word('A turtle swims underwater.','underwater')).toEqual(['물속에서'])
 expect(word('She has an underwater camera.','underwater')).toEqual(['수중의'])
 expect(word('The glass is full of water.','glass')).toEqual(['유리잔'])
 expect(word('This is a legal term.','legal')).toEqual(['법률의'])
 expect(word('Is it legal to park here?', 'legal')).toEqual(['합법적인'])
 expect(word('She wore an engagement ring.','engagement')).toEqual(['약혼'])
 expect(word('We support civic engagement.','engagement')).toEqual(['참여'])
 expect(word('The education minister spoke.','minister')).toEqual(['장관'])
 expect(word('The minister preached.','minister')).toEqual(['목사'])
 expect(word("She's our team captain.",'captain')).toEqual(['주장'])
 expect(word('I spoke to the captain of the ship.','captain')).toEqual(['선장'])
 expect(word('The captain announced our flight time.','captain')).toEqual(['기장'])
 expect(word('He is a captain in the army.','captain')).toEqual(['대위'])
 expect(word('The local authorities responded.','authorities')).toEqual(['당국'])
 expect(word('They live in the country.','country')).toEqual(['시골'])
 expect(word('She listens to country music.','country')).toEqual(['컨트리 음악'])
 expect(word('Take a step back.','step')).toEqual(['걸음'])
 expect(word('The kids sat on the front steps.','steps')).toEqual(['계단'])
 expect(word('Please step aside.','step')).toEqual(['발을 내딛다'])
 expect(word("He's an experienced technician.",'experienced')).toEqual(['경험이 많은'])
 expect(word('I had experienced a headache before.','experienced')).toEqual(['경험하다'])
 expect(word('Can you track monthly spending?','spending')).toEqual(['지출'])
 expect(word('I enjoy spending time with you.','spending')).toEqual(['보내다'])
 expect(word('She has a degree in art.','degree')).toEqual(['학위'])
 expect(word('It was 25 degrees in the shade.','degrees')).toEqual(['도'])
 expect(word('I have math during third period.','period')).toEqual(['교시'])
 expect(word('They met over a period of six months.','period')).toEqual(['기간'])
 expect(word('A cricket chirped outside.','cricket')).toEqual(['귀뚜라미'])
 expect(word('They play cricket on Saturdays.','cricket')).toEqual(['크리켓'])
 expect(word('The tools are in the garden shed.','shed')).toEqual(['창고'])
 expect(word('Trees shed their leaves in the fall.','shed')).toEqual(['잎을 떨구다'])
 expect(word('They sow the seeds.','sow')).toEqual(['씨를 뿌리다'])
 expect(word('A sow and her piglets lay in the shade.','sow')).toEqual(['암퇘지'])
 expect(word('The soup is boiling.','boiling')).toEqual(['끓다'])
 expect(word('The leaves are falling.','leaves')).toEqual(['잎'])
 expect(word('The leaves are falling.','falling')).toEqual(['떨어지다'])
 expect(word('The phone is charging.','charging')).toEqual(['충전하다'])
 expect(word('The rocket is rising.','rising')).toEqual(['오르다'])
 expect(word('A ladder is against the wall.','against')).toEqual(['기대어'])
 expect(word('A crab is between two shells.','shells')).toEqual(['껍데기'])
 expect(word('Open this link in a new tab.','tab')).toEqual(['탭'])
 expect(word('Put these drinks on my tab.','tab')).toEqual(['계산서'])
 expect(word('Pull the tab to open the can.','tab')).toEqual(['손잡이'])
 expect(word('They barred cars from the square.','barred')).toEqual(['금지하다'])
 expect(word('I bought a bar of dark chocolate.','bar')).toEqual(['한 개'])
 expect(word('We met at a small bar near the station.','bar')).toEqual(['술집'])
 expect(word('Add a pinch of salt.','pinch')).toEqual(['한 꼬집'])
 expect(word("I can't bear the noise.",'bear')).toEqual(['견디다'])
 expect(word('A bear came out of the woods.','bear')).toEqual(['곰'])
 expect(word('Why should they bear the cost?','bear')).toEqual(['부담하다'])
 expect(word('The music room is free.','free')).toEqual(['비어 있는'])
 expect(word('Admission is free today.','free')).toEqual(['무료인'])
 expect(word('They attribute the discrepancy to a sensor.','attribute')).toEqual(['원인을 돌리다'])
 expect(word('The line was an artifact of compression.','artifact')).toEqual(['인위적 오류'])
 expect(word('We risk obscuring the very patterns we study.','risk')).toEqual(['위험을 감수하다'])
 expect(word('We risk obscuring the very patterns we study.','very')).toEqual(['바로 그'])
 expect(word('Can you translate the email?','translate')).toEqual(['번역하다'])
 expect(word('Does this translate into higher sales?','translate')).toEqual(['이어지다'])
 expect(word('Our rooms overlook the sea.','overlook')).toEqual(['내려다보다'])
 expect(word('Do not overlook the risks.','overlook')).toEqual(['간과하다'])
 expect(word('Turn left after the bowling alley.','bowling alley')).toEqual(['볼링장'])
 expect(word('The number of orders doubled in May.','doubled')).toEqual(['두 배가 되다'])
 expect(word('She slipped a note into my bag.','slipped')).toEqual(['슬쩍 넣다'])
 expect(word('She can neither read nor write.','neither')).toEqual(['둘 다 하지 않다'])
 expect(word('Neither of them knew the answer.','Neither')).toEqual(['둘 다 아님'])
 expect(word('Our neighbors play the drums.','play')).toEqual(['연주하다'])
 expect(word('Can you play chess?','play')).toEqual(['놀이를 하다'])
 expect(word('My friends are playing basketball in the park.','playing')).toEqual(['경기하다'])
 expect(word('They play outside.','play')).toEqual(['놀다'])
 expect(word('She watched a play.','play')).toEqual(['연극'])
 expect(word('Turn right at the next light.','light')).toEqual(['신호등'])
 expect(word('We took a wrong turn.','turn')).toEqual(['회전'])
 expect(word('We travel by train.','travel')).toEqual(['여행하다'])
 expect(word('We met at the front gate.','gate')).toEqual(['대문'])
 expect(word('Our gate is near the cafe.','gate')).toEqual(['탑승구'])
 expect(word('I called her three times.','times')).toEqual(['번'])
 expect(word('What time is it?','time')).toEqual(['시각'])
 expect(word('Sales fell short of our projections.','fell short of')).toEqual(['~에 미치지 못하다'])
 expect(word('We outsource payroll processing.','payroll')).toEqual(['급여 관리'])
 expect(word('The company is facing insolvency.','facing')).toEqual(['직면하다'])
 expect(word('Can we renegotiate the terms?','terms')).toEqual(['조건'])
 expect(word('Staff attrition has slowed.','slowed')).toEqual(['느려지다'])
 expect(word('Both sides accepted arbitration.','sides')).toEqual(['편'])
 expect(word('The chair opened the meeting.','chair')).toEqual(['의장'])
 expect(word('Will you chair the discussion?','chair')).toEqual(['주재하다'])
 expect(word('We need a table and two chairs.','chairs')).toEqual(['의자'])
 expect(word('The chair is here.','chair')).toEqual([])
 expect(word('Two delegates abstained from the vote.','delegates')).toEqual(['대표'])
 expect(word('I delegate routine tasks to my team.','delegate')).toEqual(['위임하다'])
 expect(word('The judge found the restriction unconstitutional.','found')).toEqual(['여기다'])
 expect(word('We found evidence in the text.','found')).toEqual(['찾다'])
 expect(word('The witnesses corroborated her account.','account')).toEqual(['설명'])
 expect(word('The court ruled that the confession was inadmissible.','ruled')).toEqual(['판결하다'])
 expect(word('The hearing was adjourned.','hearing')).toEqual(['청문회'])
 expect(word('The judge scheduled a hearing for Friday.','hearing')).toEqual(['심리'])
 expect(word('The app comes with a free trial.','trial')).toEqual(['체험'])
 expect(word('Several clinical trials ended.','trials')).toEqual(['시험'])
 expect(word('The governor vetoes the bill.','vetoes')).toEqual(['거부권을 행사하다'])
 expect(word('The talks reached an impasse.','talks')).toEqual(['회담'])
 expect(word('Intergenerational equity matters.','equity')).toEqual(['형평성'])
 expect(word("The company's equity rose last year.",'equity')).toEqual(['자기자본'])
 expect(word('Did you attend the public hearing?','hearing')).toEqual(['공청회'])
 expect(word('Our hearing aids are new.','hearing')).toEqual(['청력'])
 expect(word('I look forward to hearing from you.','hearing')).toEqual(['듣다'])
 expect(word('I picked flowers.','picked')).toEqual(['따다'])
 expect(word('Pick a number.','Pick')).toEqual(['고르다'])
 expect(word('They voted on the motion.','motion')).toEqual(['동의안'])
 expect(word('A motion sensor is on.','motion')).toEqual(['움직임'])
 expect(word('There was an oversight.','oversight')).toEqual(['실수'])
 expect(word('An oversight committee met.','oversight')).toEqual(['감독'])
 expect(word('We need oversight.','oversight')).toEqual([])
 expect(word('I had left my notebook at home.','left')).toEqual(['남기다'])
 expect(word('Turn left here.','left')).toEqual(['왼쪽의'])
 expect(word('We left for work.','left')).toEqual(['떠나다'])
 expect(word('Is there any bread left?','left')).toEqual(['남은'])
 expect(word('I bought a book.','book')).toEqual(['책'])
 expect(word('I logged out of the account.','account')).toEqual(['계정'])
 expect(word('Verify the account balances.','account')).toEqual(['계좌'])
 expect(word('The estimate failed to account for the experiences of others.','account for')).toEqual(['고려하다'])
 expect(word('Can you account for the delay?','account for')).toEqual(['설명하다'])
 expect(word('Buses account for half of all trips.','account for')).toEqual(['차지하다'])
 expect(word('The guests want a room with a view.','view')).toEqual(['전망'])
 expect(word('My views on this issue have changed.','views')).toEqual(['견해'])
 expect(word('I bought a vacuum cleaner.','cleaner')).toEqual(['청소기'])
 expect(word("My suit is at the dry cleaner’s.","dry cleaner's")).toEqual(['세탁소'])
 expect(word("Can you find a dry cleaner nearby?",'cleaner')).toEqual(['세탁소'])
 expect(word("There's a cold breeze today.",'cold')).toEqual(['차가운'])
 expect(word("I have a cold.",'cold')).toEqual(['감기'])
 expect(word("It was cold outside.",'cold')).toEqual(['추운'])
 expect(word("It's a glass of cold water.",'cold')).toEqual(['차가운'])
 expect(word("The swelling has gone down.",'gone down')).toEqual(['가라앉다'])
 expect(word("Prices went down last week.",'went down')).toEqual(['떨어지다'])
 expect(word("I'm content with my job.",'content')).toEqual(['만족한'])
 expect(word("Where can I find the course content?",'content')).toEqual(['콘텐츠'])
 expect(word('I filled out the form.','form')).toEqual(['양식'])
 expect(word('Dance is a form of art.','form')).toEqual(['형태'])
 expect(word('We ran at a loss.','loss')).toEqual(['손실'])
 expect(word('It was our first loss of the season.','loss')).toEqual(['패배'])
 expect(word('I take notes on my tablet.','tablet')).toEqual(['태블릿'])
 expect(word('The box contains twelve tablets.','tablets')).toEqual(['정제'])
 expect(word('I bought two tablets.','tablets')).toEqual([])
 expect(word('She is our next speaker.','speaker')).toEqual(['발표자'])
 expect(word('When did you learn to code?','code')).toEqual(['코딩하다'])
 expect(word('The nurse took my temperature.','temperature')).toEqual(['체온'])
 expect(word('The temperature outside dropped.','temperature')).toEqual(['기온'])
 expect(word('What is the temperature of the water?','temperature')).toEqual(['온도'])
 expect(word('It looks pale blue.','pale')).toEqual(['연한'])
 expect(word('We met by chance.','chance')).toEqual(['우연'])
 expect(word('Could you show me the way?','Could')).toEqual(['해 주시겠어요'])
 expect(word('Could you swim when you were six?','Could')).toEqual(['할 수 있었다'])
 expect(word('Could I use your phone?','Could')).toEqual(['해도 될까요'])
 expect(word('I should have called you.','should')).toEqual(['했어야 했다'])
 expect(word('I must have left my wallet at home.','must')).toEqual(['했음이 틀림없다'])
 expect(word('I must have a ticket.','must')).toEqual([])
 expect(word('Would you like some tea?','Would you like')).toEqual(['~하시겠어요'])
 expect(word('Would you please call me?','Would')).toEqual(['해 주시겠어요'])
 expect(word('Would you mind waiting?','Would you mind')).toEqual(['~해 주시겠어요'])
 expect(word('We would have helped.','would')).toEqual(['했을 것이다'])
 expect(word('It was rather expensive.','rather')).toEqual(['다소'])
 expect(word('Have you ever seen a whale?','ever')).toEqual(['한 번이라도'])
 expect(word('If you ever need help, call me.','ever')).toEqual(['언젠가'])
 expect(word('We went to the cinema.','cinema')).toEqual(['영화관'])
 expect(word('I study law at school.','law')).toEqual(['법학'])
 expect(word('Prices rose in May.','rose')).toEqual(['오르다'])
 expect(word('The sun rose over the lake.','rose')).toEqual(['뜨다'])
 expect(word('He gave me a red rose.','rose')).toEqual(['장미'])
 expect(word('The bat flew away.','bat')).toEqual(['박쥐'])
 expect(word('She swung the bat.','bat')).toEqual(['방망이'])
 expect(word('We put our bags in the trunk.','trunk')).toEqual(['트렁크'])
 expect(word('I copied the text.','text')).toEqual(['글'])
 expect(word('Please text me when you arrive.','text')).toEqual(['문자를 보내다'])
 expect(word('A glass of water, please.','glass')).toEqual(['유리잔'])
 expect(word('Can I return this shirt?','return')).toEqual(['반품하다'])
 expect(word('Return the library books.','Return')).toEqual(['반납하다'])
 expect(word('Can I pay by credit card?','credit card')).toEqual(['신용 카드'])
 expect(word('I hope the weather holds up.','holds up')).toEqual(['유지되다'])
 expect(word('The roadwork held up traffic.','held up')).toEqual(['지연시키다'])
 expect(word('Where is baggage claim?','baggage claim')).toEqual(['수하물 찾는 곳'])
 expect(word('Where is my baggage claim ticket?','baggage claim ticket')).toEqual(['수하물 확인표'])
 expect(word('The mayor took office on Monday.','took office')).toEqual(['취임하다'])
 expect(word('I want to book a room.','book')).toEqual(['예약하다'])
 expect(word('We sat on the bank of the river.','bank')).toEqual(['강둑'])
 expect(word('We were near the bank.','bank')).toEqual(['은행'])
 expect(word('My watch is broken.','watch')).toEqual(['손목시계'])
 expect(word("Let's watch a movie.",'watch')).toEqual(['보다'])
 expect(word('The wound is healing.','wound')).toEqual(['상처'])
 expect(word('I wound the string around the stick.','wound')).toEqual(['감다'])
 expect(word('I took care of the calls.','took care of')).toEqual(['맡아서 처리하다'])
 expect(word('I take care of my little brother.','take care of')).toEqual(['돌보다'])
 expect(word('I picked up the tickets.','picked up')).toEqual(['찾으러 가다'])
 expect(word('I picked up my daughter.','picked up')).toEqual(['데리러 가다'])
 expect(word('I picked up litter.','picked up')).toEqual(['줍다'])
 expect(word('I booked a meeting room.','meeting')).toEqual(['회의'])
 expect(word('Come as soon as you can.','as soon as')).toEqual(['~하자마자'])
 expect(word('We need to wipe the counter.','counter')).toEqual(['조리대'])
 expect(word('I paid at the counter.','counter')).toEqual(['계산대'])
 expect(word('We took a bus downtown.','downtown')).toEqual(['시내로'])
 expect(word('The tip of my pencil broke.','tip')).toEqual(['끝'])
 expect(word('We stopped to get gas.','gas')).toEqual(['휘발유'])
 expect(word('We talked about the spring.','spring')).toEqual([])
})
it('F04, C02 links conjugated actions to an approved phrase and dictionary sense for every generated sentence',()=>{
 const issues:string[]=[]
 let links=0
 for(const item of baseItems){
  const action=actionFor(item)
  if(!action)continue
  const phrase=item.level===2?item:phraseFor(item)
  if(!phrase||phrase.en!==action.phrase||!phrase.example||!phrase.exampleKo)issues.push('Missing phrase/example '+item.id)
  const token=tokensOf(item.en)[action.offset]
  const lemma=action.phrase.split(' ')[0]
  const actions=formCandidates(token).filter(i=>i.pos==='동사'&&i.en===lemma&&(!action.sense||i.ko===action.sense))
  if(!action.skip&&actions.length!==1)issues.push('Check '+item.slot+' '+lemma+' '+action.sense)
  if(!action.skip&&actions.length===1&&!wordLinks(item).some(l=>l.item.id===actions[0].id&&l.item.ko===actions[0].ko&&!l.ambiguous))issues.push('Wrong link '+item.id)
  links++
 }
 expect([...new Set(issues)].slice(0,16)).toEqual([])
 expect(links).toBeGreaterThanOrEqual(11000)
},60000)
it('F04, P01 links every mood and weather slot to the adjective or complete expression',()=>{
 const slots=new Map<string,string>()
 for(const name of ['08-feelings','09-weather']){
  for(const line of readFileSync('content/slots/'+name+'.txt','utf8').split(/\r?\n/)){
   if(!line||line.startsWith('@')||line.startsWith('#'))continue
   const [slot,,label]=line.split('|')
   slots.set(slot,label)
  }
 }
 const glosses:Record<string,string>={lost:'막막한',content:'만족한',down:'울적한',tense:'긴장한',guilty:'죄책감을 느끼는',upset:'속상한',insecure:'자신이 없는',anxious:'불안한',cold:'추운',hot:'더운',dry:'건조한',gray:'흐린',cool:'서늘한',gloomy:'어둑한',bright:'밝은',clear:'맑은',mild:'온화한'}
 const issues=new Set<string>(),seen=new Set<string>()
 let count=0
 for(const item of baseItems){
  const label=slots.get(item.slot??'')
  if(!label)continue
  seen.add(label)
  count++
  const links=wordLinks(item)
  for(const word of label.split(' and ')){
   const link=links.find(l=>l.item.en===word)
   if(!link||link.ambiguous||(word.includes(' ')?link.item.level!==2:link.item.pos!=='형용사')||
     (glosses[word]&&glosses[word]!==link.item.ko))issues.add(word+' / '+(link?.ambiguous?'unresolved':link?.item.ko))
  }
 }
 expect([...issues]).toEqual([])
 expect(seen.size).toBe(slots.size)
 expect(count).toBeGreaterThanOrEqual(2269)
})
it('F04 preserves context when a new sense shares only a short Korean translation',()=>{
 const inspect=(en:string,token:string)=>wordLinks({id:'lesson:reading',en,ko:'',level:4,grade:1,topic:'일상'})
  .find(l=>l.token.toLowerCase()===token)
 for(const [line,token,ko] of [
  ['I go to school by bus.','by','~을 타고'],
  ['Can I pay by credit card?','by','~을 이용하여'],
  ['I got a six-digit code by text.','by','~을 이용하여'],
  ['Do you offer tours in English?','in','~어로'],
  ['Take a photo with my camera.','with','~을 써서'],
  ['It took several visits to diagnose the sleep disorder.','visits','진료'],
  ['His family built up their wealth over several generations.','over','~동안에'],
 ])expect(inspect(line,token)?.item.ko,line).toBe(ko)
 for(const [line,token,gloss,other] of [
  ['Some people argue that the park should stay open.','some','일부','조금'],
  ['Warm air comes through this duct.','comes','나오다','상품이 나오다'],
  ['Is there any bread left?','any','조금이라도','조금이라도 더'],
  ['Do you have this in blue?','in','~로','~한 목소리로'],
  ['She hooked her bag over the back of the chair.','over','~에 걸쳐','~동안에'],
  ['Nine divided by four leaves a remainder of one.','by','~로','~을 타고'],
  ['The film ends with a poignant farewell.','with','~로','~을 써서'],
 ]){
  const reading=inspect(line,token)
  expect(reading?.usage?.gloss,line).toBe(gloss)
  expect(reading?.item.ko,line).not.toBe(other)
 }
})
it('F04 leaves uncertain word links open instead of inventing a translation',()=>{
 const missing=new Map<string,number>()
 const unresolved=new Map<string,number>(),problems:string[]=[]
 const selected=new Set(process.env.DAYLING_LOOKUP?.toLowerCase().split(',').map(term=>term.trim()).filter(Boolean))
 const context=selected.size?new Map<string,string[][]>():null
 const grammarUse=process.env.DAYLING_GRAMMAR?new Map<string,string[]>():null
 const audit=process.env.DAYLING_LINKS==='1' ? new Map<string,string[][]>() : null
 let total=0,open=0
 for(const item of baseItems){
  if(item.level<2)continue
  const seen=new Set<string>()
  const tokens=tokensOf(item.en).map(w=>w.toLowerCase())
  const annotated=new Set(notation(item.en).flatMap(note=>note.short.toLowerCase().split(' ')))
  for(let i=0;i<tokens.length;i++){
   const key=tokens[i]
   const match=expressionAt(tokens,i)
   if(match){i+=match.parts.length-1;continue}
   if(!key||annotated.has(key)||formCandidates(key).length)continue
   missing.set(key,(missing.get(key)??0)+1)
  }
  for(const link of wordLinks(item)){
   total++
   const id=link.grammar?'!'+link.grammar+'|'+link.token:link.ambiguous?'?'+link.token.toLowerCase():link.item.id+'|'+link.item.ko
   if(link.grammar){
    if(!grammarIndex.has(link.grammar))problems.push(item.id+' missing grammar '+link.grammar)
    if(grammarUse){
     const group=grammarUse.get(id)??[]
     group.push(item.en)
     grammarUse.set(id,group)
    }
   }
   if(context&&!link.grammar){
    const keys=new Set((link.choices??[link.item]).map(i=>i.en.toLowerCase()))
    for(const key of keys)if(selected.has(key)){
     const rows=context.get(key)??[]
     rows.push([item.pattern??'',item.slot??'',link.token,link.ambiguous?'':link.item.ko,item.en])
     context.set(key,rows)
    }
   }
   if(link.ambiguous&&(link.choices?.length??0)<2)problems.push(item.id+' missing alternatives')
   // One preposition can express direction and time in the same sentence.
   const reading=id+'|'+(link.usage?.gloss??'')
   if(seen.has(reading)||link.item.level>2||!link.item.ko||link.item.id===item.id)problems.push(item.id+' / '+reading)
   seen.add(reading)
   if(!link.ambiguous)continue
   const term=link.token.toLowerCase()
   if(audit){
    const rows=audit.get(term)??[]
    rows.push([item.pattern??'',item.slot??'',item.en,...(link.choices??[]).map(choice=>choice.en+'|'+choice.ko)])
    audit.set(term,rows)
   }
   unresolved.set(term,(unresolved.get(term)??0)+1)
   open++
  }
 }
 expect(problems.slice(0,8)).toEqual([])
 expect(total).toBeGreaterThan(150000)
 if(process.env.DAYLING_COVERAGE){
  console.log('Word links',total-open,'resolved /',open,'open')
  console.log('Missing '+missing.size+' '+[...missing].sort((a,b)=>b[1]-a[1]).map(([word,n])=>word+'='+n).join(' '))
  console.log([...unresolved].sort((a,b)=>b[1]-a[1]).slice(0,95).map(([word,n])=>word+' '+n).join(' · '))
 }
 if(context){
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/lookup.json',JSON.stringify(Object.fromEntries(context)))
 }
 if(grammarUse){
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/auxiliaries.json',JSON.stringify(Object.fromEntries(grammarUse)))
 }
 if(audit){
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/open-choices.json',JSON.stringify(Object.fromEntries(audit)))
 }
 expect([...missing.keys()]).toEqual([])
},60000)
it('F04, P01 uses the contextual sense in each family of recurring exercises',()=>{
 const payments=baseItems.filter(i=>i.pattern==='shop-card')
 expect(payments).toHaveLength(90)
 for(const item of payments){
  expect(notation(item.en)).toContainEqual({short:'original form of payment',long:'원래 결제 수단'})
  expect(wordLinks(item).some(l=>l.item.en==='original')).toBe(false)
 }
 const receipt=wordLinks({...payments[0],id:'user-receipt',pattern:undefined,en:'Do you still have the original receipt?'})
 expect(receipt.find(l=>l.item.en==='original')).toMatchObject({ambiguous:false,item:{ko:'원래의'}})
 for(const [select,lemma,gloss,min] of [
  [(i:Item)=>i.pattern==='way-pass','pass','지나가다',77],
  [(i:Item)=>i.pattern==='day-doc','pass','고개',30],
  [(i:Item)=>i.pattern==='debate-minority','draw','도출하다',81],
  [(i:Item)=>i.pattern==='shop-match','match','맞추다',90],
  [(i:Item)=>i.pattern==='office-condition','round','한 차례',34],
  [(i:Item)=>i.pattern==='order-told','server','식당 직원',83],
  [(i:Item)=>i.slot==='cookie','chip','조각',34],
  [(i:Item)=>i.slot==='doc-edit'||i.slot==='study-listen','recording','녹음',72],
  [(i:Item)=>i.slot==='data-privacy'||i.slot==='device-privacy','privacy','개인 정보 보호',69],
  [(i:Item)=>i.slot==='device-reset','reset','재설정하다',37],
  [(i:Item)=>i.slot==='habit-screen','limit','제한하다',15],
  [(i:Item)=>i.slot==='habit-cardio','track','기록하다',15],
  [(i:Item)=>i.pattern==='digital-error','error','오류',55],
  [(i:Item)=>i.slot==='work-forecast','forecast','예측',42],
  [(i:Item)=>['day-expect','day-change','day-conditions','land-check'].includes(i.pattern??''),'forecast','예보',108],
  [(i:Item)=>i.slot==='role-sales','representative','담당자',34],
  [(i:Item)=>i.pattern==='symptom-record','experience','경험하다',19],
  [(i:Item)=>i.pattern==='habit-change','organize','정리하다',26],
  [(i:Item)=>i.pattern==='debate-enough','spend','쓰다',81],
  [(i:Item)=>['people-interview','people-expect','people-shadow','debate-minority','land-holiday','sport-time','play-tradition'].includes(i.pattern??'')||i.slot==='habit-out','spend','보내다',474],
  [(i:Item)=>['task-clear','help-write','help-easier','class-panic'].includes(i.pattern??''),'step','단계',374],
  [(i:Item)=>i.slot==='study-edit','introduction','서론',37],
  [(i:Item)=>i.pattern==='object-lost','lose','잃다',74],
  [(i:Item)=>i.pattern==='spot-watching','go down','지다',12],
  [(i:Item)=>i.slot==='cold-brew','cold brew','콜드브루',34],
  [(i:Item)=>i.slot==='city-cleaners',"dry cleaner's",'세탁소',37],
  [(i:Item)=>i.slot==='symptom-fatigue','dry cough','마른기침',10],
  [(i:Item)=>['mood-recent','mood-acting','mood-break'].includes(i.pattern??''),'feel','느끼다',160],
  [(i:Item)=>i.pattern==='mood-answer','point','시점',60],
  [(i:Item)=>i.pattern==='mood-acting','expression','표정',60],
  [(i:Item)=>i.pattern==='debate-evidence','argument','주장',81],
  [(i:Item)=>i.pattern==='shop-online-stock','clerk','점원',90],
  [(i:Item)=>i.pattern==='shop-error','tag','꼬리표',90],
  [(i:Item)=>i.slot==='mine-badge'||i.slot==='mine-handle','tag','이름표',58],
 ] as const){
  const samples=baseItems.filter(select)
  expect(samples.length,lemma).toBeGreaterThanOrEqual(min)
  for(const sample of samples){
    const link=wordLinks(sample).find(row=>row.item.en===lemma)
    expect(link?.ambiguous,sample.id).toBe(false)
    expect(link?.item.ko,sample.id).toBe(gloss)
  }
 }
})
it('F01, F04 distinguishes auxiliary verbs, city names and possessives',()=>{
 expect(notation("If I'd known, I'd have called.")).toEqual([{short:"I'd",long:'I had'},{short:"I'd",long:'I would'}])
 expect(notation("It's been a while.")).toEqual([{short:"It's",long:'It has'}])
 expect(notation("The moderator’s notes are ready.")).toEqual([])
 expect(notation('Seoul is the capital of South Korea.')).toEqual([{short:'Seoul',long:'서울'},{short:'South Korea',long:'대한민국'}])
 expect(notation('I saw Kim in Korea.')).toEqual([{short:'Kim',long:'김 (성)'},{short:'Korea',long:'한국'}])
 expect(notation('I cannot go.')).toContainEqual({short:'cannot',long:'~할 수 없다 · can의 부정형'})
 expect(notation('A New Yorker showed me around.')).toEqual([])
 expect(notation("It'll be cold in New York.")).toContainEqual({short:"It'll",long:'It will'})
 expect(notation("It'll be cold in New York.")).toContainEqual({short:'New York',long:'뉴욕'})
 expect(wordLinks({id:'user-xyz',en:'I live in New York.',ko:'',topic:'일상',grade:1,level:4}).some(row=>row.item.en==='new')).toBe(false)
 const deadlines=baseItems.filter(i=>i.pattern==='office-deadline')
 expect(deadlines.length).toBeGreaterThan(0)
 for(const item of deadlines){
  const short=item.en.replace('we had originally',"we'd originally")
  expect(notation(short),item.id).toContainEqual({short:"we'd",long:'we had'})
 }
 for(const item of baseItems.filter(i=>i.pattern==='task-repeat')){
  expect(notation(item.en).find(v=>v.short==="I'd"),item.id).toHaveProperty('long','I had')
 }
})
it('L03–05, R01 rotates meanings between reviews and only schedules a matching sense',()=>{
 const entry=findWord('bank')!
 const natural=inSense(entry,'강둑')
 const bankGrade=inSense(entry,'은행').grade
 expect(bankGrade).toBe(0)
 const fixed=Date.UTC(2026,10,12,13)
 function exercise(p:Profile,when:number,opts:Partial<typeof initialConfig>={},estimate=1){
   const scope={...initialConfig,...opts}
   const pool=filterItems([entry],scope)
   return plan({pool,size:1,ratio:100,types:['meaning'],meta:p.meta,progress:buildProgress(p.attempts),scope,now:when,grade:estimate})
 }
 function attempt(sense:string,answer:string){
   const q=question(inSense(entry,sense),'meaning',baseItems)
   const s=begin('한 단어의 두 가지 뜻',[q])
   return submit(edit(setSession(initialProfile(),s),s.id,{draft:answer}),s.id,q.id,entry,false,fixed)
 }
 const p=attempt('강둑','강둑')
 const due=+buildProgress(p.attempts).ordered[0].card.due
 expect(due).toBeGreaterThan(fixed)
 expect(exercise(initialProfile(),fixed).rows[0].item.ko).toBe('은행')
 expect(exercise(initialProfile(),fixed,{},3).rows[0].item.ko).toBe('강둑')
 expect(exercise(p,fixed+1).rows[0].item.ko).toBe('은행')
 const actual=exercise(p,due+1)
 expect(actual.rows[0].item.ko).toBe('강둑')
 expect(actual.scheduled).toBe(1)
 for(const opts of [{grade:bankGrade},{topic:'여행'},{query:'은행'}]){
  const result=exercise(p,due+1,opts)
  expect(result.scheduled).toBe(0)
  expect(result.rows[0].item.ko).toBe('은행')
  expect(result.fresh).toBe(0)
 }
 expect(exercise(p,due+1,{grade:bankGrade,topic:'자연'}).rows).toHaveLength(0)
 const wrong=attempt('강둑','은행')
 expect(exercise(wrong,fixed+1).rows[0].item.ko).toBe('강둑')
 const pref=initialProfile()
 pref.meta[entry.id]={...emptyMeta(),saved:true,sense:natural.ko}
 expect(exercise(pref,fixed).rows[0].item.ko).toBe('강둑')
 expect(exercise(pref,fixed,{grade:bankGrade}).rows[0].item.ko).toBe('은행')
 const retry=exercise(attempt('은행','은행'),fixed+1)
 expect(retry.rows[0].item.ko).toBe('강둑')
 expect(retry.fresh).toBe(0)
})
it('C06 uses one primary stress per word and a reading appropriate for the chosen meaning',()=>{
 const words=baseItems.filter(i=>i.level===1)
 const extraStress=words.filter(w=>[w.ipa,...(w.senses??[]).map(s=>s.ipa)].some(ipa=>!ipa||/ˈ.+ˈ/.test(ipa)))
 expect(extraStress.map(w=>w.en)).toEqual([])
 const readings:Record<string,string>={
  buffet:'bəˈfeɪ',combine:'kəmˈbaɪn',discount:'ˈdɪskaʊnt',convert:'kənˈvɝt',compress:'kəmˈpɹɛs',
  essay:'ˈɛseɪ',recall:'ɹɪˈkɑl',extract:'ɪkˈstɹækt',overflow:'ˌoʊvɚˈfloʊ',sightseeing:'ˈsaɪtˌsiɪŋ'
 }
 for(const [word,sound] of Object.entries(readings))expect(findWord(word)?.ipa,word).toBe(sound)
})

it('C06 distinguishes pronunciation and synonyms by part of speech',()=>{
 for(const [word,gloss,sound] of [
  ['duplicate','복제하다','ˈdupləˌkeɪt'],['duplicate','사본','ˈdupləkət'],['duplicate','중복된','ˈdupləkət'],
  ['extract','추출하다','ɪkˈstɹækt'],['extract','발췌문','ˈɛkstɹækt'],['extract','추출물','ˈɛkstɹækt'],
  ['row','행','ɹoʊ'],['row','말다툼','ɹaʊ'],['reset','재설정하다','ˌɹiˈsɛt'],['reset','초기화','ˈɹisɛt']
 ]){
  const selected=inSense(findWord(word)!,gloss)
  expect(selected,word+' '+gloss).toMatchObject({ko:gloss,ipa:sound})
 }
 const permit=findWord('permit')!
 const document=inSense(permit,'허가증')
 expect(relatedTo(permit)?.similar.map(i=>i.en)).toContain('allow')
 expect(relatedTo(document)?.similar??[]).toEqual([])
 expect(document.ipa).toBe('ˈpɝmɪt')
 expect(permit.ipa).toBe('pɚˈmɪt')
 const graduate=findWord('graduate')!
 expect(graduate.ipa).toMatch(/eɪt$/)
 expect(inSense(graduate,'졸업생').ipa).toMatch(/ət$/)
 expect(findWord('convict')?.ipa).toBe('kənˈvɪkt')
 expect(inSense(findWord('convict')!,'유죄 판결을 받은 사람').ipa).toBe('ˈkɑnvɪkt')
 expect(inSense(findWord('delegate')!,'위임하다').ipa).toMatch(/eɪt$/)
 expect(inSense(findWord('delegate')!,'대표').ipa).toMatch(/ət$/)
 expect(inSense(findWord('advocate')!,'옹호자').ipa).toMatch(/ət$/)
 expect(inSense(findWord('advocate')!,'옹호하다').ipa).toMatch(/eɪt$/)
 expect(findWord('accent')?.ipa).toBe('ˈæksənt')
 expect(findWord('perfect')?.ipa).toBe('ˈpɝfɛkt')
 expect(inSense(findWord('perfect')!,'완성하다').ipa).toBe('pɚˈfɛkt')
})
it('C02, F03, F04 locates the learning target in reviewed examples without rewriting the original text',()=>{
 const missing:string[]=[]
 for(const item of baseItems){
  if(item.level>2)continue
  for(const sense of item.senses??[item]){
   const entry=inSense(item,sense.ko)
   if(!entry.example)continue
   const runs=exampleRuns(entry)
   if(runs.map(run=>run.text).join('')!==entry.example)throw Error('Lost original text '+item.en)
   if(!runs.some(run=>run.kind==='focus'))missing.push(entry.en+' | '+entry.example)
  }
 }
 expect(missing).toEqual([])
})
it('P02, C06 accepts only reviewed spelling variants and respects the selected meaning',()=>{
 const publicWords=baseItems.filter(i=>i.level===1)
 const canonical=new Set(publicWords.map(i=>i.en.toLowerCase()))
 const seen=new Set<string>()
 for(const [word,rule] of spellings){
  const entry=publicWords.find(i=>i.en.toLowerCase()===word)!
  expect(entry,word).toBeTruthy()
  expect(rule.forms.length).toBeGreaterThan(0)
  const item=inSense(entry,rule.gloss)
  expect(item.alt,word).toEqual(rule.forms)
  for(const form of rule.forms){
   const key=form.toLowerCase()
   expect(key.split(' ').length).toBeLessThanOrEqual(2)
   expect(seen.has(key),form).toBe(false)
   seen.add(key)
   const separate=canonical.has(key)
   if(separate){
    expect([word,key].sort()).toEqual(['enquiry','inquiry'])
    expect(spellings.get(key)?.forms).toContain(word)
    expect(question(item,'dictate',baseItems).cue).toBeUndefined()
    expect(check(item,question(item,'dictate',baseItems),form)).toBe('correct')
   }
   const target=separate?publicWords.find(i=>i.en.toLowerCase()===key)!:item
   expect(findWord(form),form).toMatchObject({id:target.id,ko:target.ko})
   expect(check(item,question(item,'spelling',baseItems),form,true),form).toBe('correct')
   expect(maskedExample({...item,example:'Learn '+form+' today.'})).toBe('Learn _____ today.')
   expect(searchLibrary(publicWords,{},form)[0]?.id,form).toBe(target.id)
  }
 }
 expect(findWord('enquiries')?.en).toBe('enquiry')
 expect(findWord('inquiries')?.en).toBe('inquiry')
 expect(formCandidates('travelled').some(i=>i.en==='travel'&&i.pos==='동사')).toBe(true)
 expect(formCandidates('cancelled').some(i=>i.en==='cancel')).toBe(true)
 expect(formCandidates('practised').map(i=>i.ko)).toEqual(['연습하다'])
 expect(findWord('sown')?.en).toBe('sow')
 expect(findWord('data sets')?.en).toBe('dataset')
 expect(findWord('plug-ins')?.en).toBe('plugin')
 expect(findWord('lenses')?.en).toBe('lens')
 expect(findWord('plugged')?.en).toBe('plug')
 expect(findWord('reorganised')?.en).toBe('reorganize')
 expect(findWord('queueing')?.en).toBe('queue')
 expect(findWord('queuing')?.en).toBe('queue')
 expect(findWord('tree houses')?.en).toBe('treehouse')
 expect(findWord('trimmed')?.en).toBe('trim')
 expect(findWord('tagging')?.ko).toBe('태그하다')
 expect(findWord('fungi')?.en).toBe('fungus')
 expect(findWord('larvae')?.en).toBe('larva')
 expect(findWord('colours')?.en).toBe('color')
 expect(findWord('organising')?.en).toBe('organize')
 expect(findWord('analysed')?.en).toBe('analyze')
 expect(findWord('sidestepped')?.en).toBe('sidestep')
 expect(findWord('runners-up')?.en).toBe('runner-up')
 expect(findWord('sportswomen')?.en).toBe('sportswoman')
 expect(findWord('medallists')?.en).toBe('medalist')
 expect(findWord('warmup')?.en).toBe('warm-up')
 expect(findWord('skate park')?.en).toBe('skatepark')
 expect(findWord('theatregoers')?.en).toBe('theatergoer')
 expect(findWord('matinée')?.en).toBe('matinee')
 expect(findWord('hip hop')?.en).toBe('hip-hop')
 expect(findWord('closeups')?.en).toBe('close-up')
 expect(findWord('mouse pads')?.en).toBe('mousepad')
 const practice=findWord('practice')!
 expect(inSense(practice,'연습').alt).toBeUndefined()
 expect(check(inSense(practice,'연습'),question(practice,'spelling',baseItems),'practise')).toBe('wrong')
 expect(baseItems.flatMap(i=>i.alt??[]).some(alt=>!alt.trim())).toBe(false)
 expect(check(inSense(practice,'연습하다'),question(practice,'spelling',baseItems),'practise')).toBe('correct')
 const resume=findWord('resume')!
 const verb=inSense(resume,'재개하다')
 expect(verb.alt).toBeUndefined()
 expect(check(verb,question(verb,'spelling',baseItems),'résumé')).toBe('wrong')
 expect(formCandidates('résumé').map(word=>word.ko)).toEqual(['이력서'])
 expect(formCandidates('résumés').map(word=>word.ko)).toEqual(['이력서'])
 expect(closestExample('doughnutr',['donut','doughnut'],false,true)?.example).toBe('doughnut')
 const workout=findWord('workout')!
 expect(check(workout,question(workout,'spelling',baseItems),'work out')).toBe('wrong')
})
it('F03, F04, C04 finds alternate word boundaries before deduplication without joining separate sentences',()=>{
 const words=splitText('Phone, cell phones, cell phone, cell. Phone! café re\u0301sume\u0301; light\nbulb','words',pairedSpelling)
 expect(words.map(r=>r[0])).toEqual(['phone','cell phones','cell phone','cell','café','résumé','light','bulb'])
 expect(extractForms(words).map(r=>r[0])).toEqual(['phone','cellphone','cell','cafe','resume','light','bulb'])
 const example='I bought two light bulbs for my desk.'
 expect(maskedExample({...findWord('lightbulb')!,example})).toBe('I bought two _____ for my desk.')
 const links=wordLinks({id:'user-sample',en:example,ko:'',topic:'일상',level:4,grade:1})
 expect(links.find(l=>l.token==='light bulbs')?.item.en).toBe('lightbulb')
 expect(links.some(l=>l.token==='light'||l.token==='bulbs')).toBe(false)
})
it('C02 reviews word counts, boundaries and dictionary lookup for every added question and alternative',()=>{
 const missing=new Map<string,string>()
 for(const item of baseItems.filter(i=>i.id.startsWith('lesson:'))){
  const [min,max]=limits[item.level]
  const size=item.en.split(/ +/).length
  expect(size,item.id).toBeGreaterThanOrEqual(min)
  expect(size,item.id).toBeLessThanOrEqual(max)
  expect(grammarIndex.has(item.grammar!),item.id).toBe(true)
  if(item.level>=7){
   expect(item.chunks!.length,item.id).toBeGreaterThanOrEqual(3)
   expect(item.literal,item.id).toBe(item.chunks!.map(([,ko])=>ko).join(' / '))
  }
 }
 if(process.env.DAYLING_READINGS){
  // Keep the original and alternate answers separate. Their wording may
  // require different grammatical roles, inflections or word meanings.
  const readings=baseItems.filter(i=>i.id.startsWith('lesson:')).map(item=>[
   item.id,[item.en,...item.alt??[]].map((en,n)=>[
    en,(n?sentenceReading(item,en).links:wordLinks(item)).map(l=>[
     l.token,l.item.en,l.grammar??(l.ambiguous?'':l.item.ko),
     ...l.choices?.map(i=>[i.en,i.ko])??[]
    ])
   ])
  ])
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/readings.json',JSON.stringify(Object.fromEntries(readings)))
 }
 const audit=process.env.DAYLING_CAPTIONS?new Map<string,string[][]>():null
 for(const item of baseItems.filter(i=>i.id.startsWith('lesson:')||i.picture)){
  for(const line of new Set([item.en,...(item.alt??[]),...(pictureData(item.picture)?.examples??[])])){
   if(audit&&item.picture){
    const links=wordLinks({...item,en:line})
    audit.set(line,links.map(l=>[l.token,l.item.en,l.grammar??l.item.ko,...(l.choices?.map(i=>i.ko)??[])]))
   }
   const tokens=tokensOf(line).map(t=>t.toLowerCase())
   const notes=new Set(notation(line).flatMap(note=>note.short.toLowerCase().split(' ')))
   for(let n=0;n<tokens.length;n++){
    const phrase=expressionAt(tokens,n)
    if(phrase){n+=phrase.parts.length-1;continue}
    const term=tokens[n]
    if(term&&!notes.has(term)&&!formCandidates(term).length)missing.set(term,item.id)
   }
  }
 }
 if(audit){
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/captions.json',JSON.stringify(Object.fromEntries(audit)))
 }
 expect([...missing]).toEqual([])
})
it('C04, C06 inflected adjectives, adverbs and quantifiers lead back to their own sense',()=>{
 const degrees=readFileSync('src/content/forms.txt','utf8').split('@degree')[1].split('@')[0].trim().split(/\r?\n/)
 const declared=new Set<string>()
 for(const entry of degrees){
  const [word,...forms]=entry.split(' ')
  const [lemma,gloss]=word.replaceAll('_',' ').split(':')
  expect(declared.has(word),word).toBe(false)
  declared.add(word)
  for(const form of forms)expect(formCandidates(form).some(i=>i.en===lemma&&(!gloss||i.ko===gloss)&&i.variants?.split(' · ').includes(form)),entry).toBe(true)
 }
 expect(findWord('freer')).toMatchObject({en:'free',ko:'자유로운'})
 expect(findWord('free')?.variants).toBeUndefined()
 expect(formCandidates('less').filter(i=>i.en==='little').map(i=>i.ko)).toEqual(['조금의'])
 expect(formCandidates('shortest').map(i=>i.ko)).toEqual(['짧은','키가 작은'])
 expect(findWord('better')?.en).toBe('better')
 expect(formCandidates('better').map(i=>i.en)).toEqual(expect.arrayContaining(['well','good']))
 expect(extractForms(['noisier','noisiest','thinner','simplest','fewer','chopping','transmitted','repelling','incurred'].map(s=>[s])).map(([w])=>w)).toEqual(['noisy','thin','simple','few','chop','transmit','repel','incur'])
 for(const typo of ['noisyer','thiner','paleer','choped','transmited','repeled','incured'])expect(findWord(typo),typo).toBeUndefined()
})

it('P04 covers complete expressions across the corpus without hiding every word or crossing punctuation',()=>{
 let phrases=0
 const forms=new Set<string>()
 const errors:string[]=[]
 for(const item of baseItems){
  if(item.level<2)continue
  const words=asWords(item.en)
  if(words.length<2)continue
  const q=question(item,'blank',baseItems)
  const target=solutions(item,q)[0]
  const prompt=blankPrompt(words,q)
  if(!fitsBlank(words,q)||!target||prompt.replace('_____',target)!==item.en)errors.push(item.en)
  if(!q.gapLength)continue
  if(/[.,;:?!] /.test(target)||check(item,q,target)!=='correct'||check(item,q,target,true)!=='correct')errors.push(item.en)
  if(asWords(target).length!==q.gapLength||!/[a-z]/i.test(prompt))errors.push(item.en)
  forms.add(target.toLowerCase())
  phrases++
 }
 expect(errors.slice(0,12)).toEqual([])
 expect(phrases).toBeGreaterThan(5500)
 expect(forms.size).toBeGreaterThan(110)
 for(const form of ['took out','sign up for','turn off'])expect(forms.has(form),form).toBe(true)
 if(process.env.AUDIT_BLANKS){
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/phrase-blanks.json',JSON.stringify({phrases,forms:[...forms].sort()}))
 }
})

it('P04 chooses contiguous spans, respects inflections and preserves old single-word gaps',()=>{
 const original=baseItems.find(i=>i.id==='drill:chores-past:trash')!
 const q=question(original,'blank',baseItems)
 expect(q).toMatchObject({gap:1,gapLength:2})
 expect(solutions(original,q)).toEqual(['took out'])
 expect(blankPrompt(asWords(original.en),q)).toBe('I _____ the trash this morning.')
 expect(check(original,q,'take out')).toBe('wrong')
 expect(check(original,q,'took')).toBe('wrong')
 expect(hintsFor(original,q).words).toEqual(['took'])
 const legacy=question(original,'blank',baseItems,0,1)
 expect(legacy.gapLength).toBeUndefined()
 expect(blankPrompt(asWords(original.en),legacy)).toBe('I _____ out the trash this morning.')
 const variant={...original,en:'Please turn off the light.',alt:['Please switch off the light.','Please extinguish the light.','Please turn off the fan.','Could you turn off the light?']}
 const group=question(variant,'blank',baseItems)
 expect(solutions(variant,group)).toEqual(['turn off','switch off','extinguish'])
 expect(check(variant,group,'switch off')).toBe('correct')
 expect(check(variant,group,'off')).toBe('wrong')
 expect(check(variant,group,'switch off the light')).toBe('wrong')
 const separated={...original,en:'Please turn the light off.'}
 expect(question(separated,'blank',baseItems).gapLength).toBeUndefined()
 const boundary={...original,en:'Please turn, off the main street.'}
 expect(question(boundary,'blank',baseItems).gapLength).toBeUndefined()
 const phrase={...original,level:2,en:'look forward to'}
 expect(question(phrase,'blank',baseItems).gapLength).toBeUndefined()
 const final={...original,en:'When did you check in?'}
 const last=question(final,'blank',baseItems)
 expect(blankPrompt(asWords(final.en),last)).toBe('When did you _____?')
 expect(solutions(final,last)).toEqual(['check in'])
})

it('L04, C06 uses math, classroom or everyday senses and explains grouped expressions',()=>{
 const links=(en:string)=>wordLinks({id:'user-example',level:4,grade:2,topic:'일상',en,ko:''})
 const selected=(en:string,token:string)=>links(en).filter(l=>l.token.toLowerCase()===token&&!l.ambiguous).map(l=>l.item.ko)
 for(const [sentence,token,meaning] of [
  ['Is this area safe at night?','area','지역'],
  ['Find the area of this rectangle.','area','넓이'],
  ['Draw a square.','square','정사각형'],
  ['The room is ten square meters.','square','제곱의'],
  ['We met in the town square.','square','광장'],
  ['Find the volume of the cube.','volume','부피'],
  ['Turn down the volume.','volume','음량'],
  ['What does this sign mean?','mean','의미하다'],
  ['I meant to call you yesterday.','meant','의도하다'],
  ['Find the mean of four and six.','mean','평균'],
  ['We practiced multiplication and division.','division','나눗셈'],
  ['We played outside during recess.','recess','쉬는 시간'],
  ['Draw two parallel lines.','parallel','평행한'],
  ['Parallel processing can save time.','parallel','병렬의'],
  ['Two plus three equals five.','equals','같다'],
  ['I found it right where I left it.','right','바로'],
  ['It was fun even though it rained.','even though','비록 ~이지만'],
  ["I'll go even if it rains.",'even if','설령 ~하더라도'],
  ['Even numbers include zero.','even numbers','짝수'],
  ['They are in middle school.','middle school','중학교'],
  ['Please add a question mark.','question mark','물음표'],
  ['Use the passive voice.','passive voice','수동태'],
 ])expect.soft(selected(sentence,token),sentence).toContain(meaning)
 for(const [form,lemma] of [['parentheses','parenthesis'],['jotted','jot'],['freshmen','freshman'],['misspelt','misspell'],['zeros','zero'],['millions','million']]){
  expect(findWord(form)?.en,form).toBe(lemma)
 }
 const area=baseItems.filter(i=>i.slot==='study-area')
 expect(area.length).toBeGreaterThan(20)
 for(const lesson of area)expect(wordLinks(lesson).some(link=>!link.ambiguous&&link.item.ko==='넓이'),lesson.en).toBe(true)
})
it('L04, L05 finds the intended expression or inflection without changing spelling answers',()=>{
 const exact=(query:string,level=1)=>filterItems(baseItems,{...initialConfig,level,query,queryExact:true,types:['meaning']})
 for(const [query,en,ko,level] of [
  [' ＢＯＯＫＥＤ  ','book','예약하다',1],['children','child','아이',1],
  ['강 기슭','bank','강둑',1],['우체 국','post office','우체국',2],
  ['took    care of','take care of','돌보다',2]
 ] as const){
  const pool=exact(query,level)
  expect(pool.some(i=>i.en===en&&i.ko===ko),query+' '+pool.map(i=>i.en)).toBe(true)
 }
 const book=exact('booked').find(i=>i.en==='book')!
 expect(check(book,question(book,'spelling',baseItems),'booked')).toBe('wrong')
 const config={...initialConfig,grade:book.grade,topic:book.topic,query:'BOOKED',queryExact:true}
 const result=plan({pool:filterItems(baseItems,config),types:['meaning'],size:10,ratio:0,grade:book.grade,scope:config,progress:buildProgress({}),meta:{}})
 expect(result.rows.some(r=>r.item.id===book.id&&r.item.ko==='예약하다')).toBe(true)
 expect(filterItems([book],{...config,topic:'자연'})).toEqual([])
 expect(filterItems([book],{...config,grade:6})).toEqual([])
 const rows:Item[]=[
  {id:'user-phrase',level:4,en:"I'd like a coffee.",ko:'커피를 주세요.',topic:'내 자료',grade:1},
  {id:'user-example',level:4,en:'My usual order.',ko:'늘 하는 주문이에요.',example:"I’d like a coffee.",topic:'내 자료',grade:1},
 ]
 const c={...initialConfig,level:4,query:'Ｉ’ｄ　like    a coffee.',types:['write'] as const}
 const found=(queryExact:boolean)=>filterItems(rows,{...c,queryExact,types:[...c.types]}).map(i=>i.id)
 expect(found(false)).toEqual(['user-phrase','user-example'])
 expect(found(true)).toEqual(['user-phrase'])
 const saved=initialProfile()
 saved.prefs.config={...c,types:[...c.types],queryExact:true}
 expect(profileSchema.parse(saved).prefs.config).toEqual(saved.prefs.config)
})
it('L04, F04, C06 distinguishes courses, objects, ingredients and requests when reading new and earlier lessons',()=>{
 const byText=(en:string)=>wordLinks({id:'user-food',en,ko:'',topic:'일상',level:5,grade:2})
 for(const [sentence,token,expected] of [
  ['This is my favorite dish.','dish','요리'],
  ['Put the dirty dishes in the sink.','dishes','접시'],
  ['I often cook salmon.','cook','요리하다'],
  ['My sister is a great cook.','cook','요리사'],
  ['The potatoes will cook in five minutes.','cook','익다'],
  ['I drink tea in the morning.','drink','마시다'],
  ['Does it come with a drink?','drink','음료'],
  ['Could you refill my water glass?','refill','다시 채우다'],
  ['Could we get a refill?','refill','리필'],
  ['Do you like hot sauce?','hot','매운'],
  ['We need a table for three.','table','탁자'],
  ['Fill in the table.','table','표'],
  ['We play table tennis.','table tennis','탁구'],
  ['The green pepper is fresh.','pepper','고추'],
  ['Pass the salt and pepper.','pepper','후추'],
  ['I need a clean cutting board.','cutting board','도마'],
  ['Please order some ground beef.','ground beef','다진 소고기'],
  ['We got a lobster roll.','lobster roll','랍스터 롤'],
  ['I asked for a coffee to go.','coffee to go','포장할 커피'],
  ['I heated the soup up.','heated the soup up','데우다'],
  ['Leave the onions out.','leave the onions out','빼다'],
  ['Take the butter out of the fridge.','take the butter out','꺼내다'],
  ['Please throw the box away.','throw the box away','버리다'],
  ['The chef shaved a black truffle.','shaved','얇게 저미다'],
  ['How do you take your coffee?','take','곁들여 마시다'],
  ['Taste the soup before dinner.','taste','맛보다'],
  ['These grapes taste sour.','taste','맛이 나다'],
  ['Please pass the salt.','pass','건네다'],
  ['She passed the ball.','passed','패스하다'],
  ['The steak is medium rare.','medium rare','미디엄 레어로'],
  ['Is this the regular price?','regular','일반적인'],
  ['We take regular breaks.','regular','정기적인']
 ])expect.soft(byText(sentence).filter(l=>l.token.toLowerCase()===token&&!l.ambiguous).map(l=>l.item.ko),sentence).toContain(expected)
 expect(byText('We have to go now.').some(l=>l.item.ko.includes('포장'))).toBe(false)
 expect(byText('Look at this table.').some(l=>l.token==='table'&&l.ambiguous)).toBe(true)
 const refill=findWord('refill')!
 expect(inSense(refill,'다시 채우다').ipa).not.toEqual(inSense(refill,'리필').ipa)
 expect(findWord('thyme')?.ipa).toBe(findWord('time')?.ipa)
 expect(findWord('drive-thru')?.en).toBe('drive-through')
})
it('L04, F04, C06 keeps travel contexts, multiword readings and earlier examples in sync',()=>{
 const byText=(en:string)=>wordLinks({id:'user-transit',en,ko:'',topic:'일상',level:5,grade:2})
 for(const [sentence,token,expected] of [
  ['We waited at the checkout.','checkout','계산대'],
  ['What time is checkout?','checkout','퇴실'],
  ['Is this area safe?','safe','안전한'],
  ['Lock the safe.','safe','금고'],
  ["Who'd like to play basketball?",'like','원하다'],
  ['I like to play basketball.','like','좋아하다'],
  ['We can stay at the hotel.','stay','머무르다'],
  ['Try to stay calm.','stay','상태를 유지하다'],
  ['I need a ride to the airport.','ride','차편'],
  ['Can you check my answer?','check','확인하다'],
  ['I left my watch in the hotel safe.','safe','금고'],
  ['You can stay here.','stay','머무르다'],
  ['Did you enjoy your stay?','stay','숙박'],
  ['Stay calm.','stay','상태를 유지하다'],
  ['Can you ride a bike?','ride','타다'],
  ['Can I get a ride?','ride','차편'],
  ['It was a long train ride.','ride','타고 가는 길'],
  ['I left it on my desk.','desk','책상'],
  ['The express bus stops here.','express','급행의'],
  ['I find it hard to express my feelings.','express','표현하다'],
  ['Where can I check my bag?','check','짐을 부치다'],
  ['Which line goes downtown?','line','노선'],
  ['I waited in line.','waited in line','줄 서서 기다리다'],
  ['We stood in line.','line','줄을 선 사람들'],
  ['Do you have a valid ticket?','valid','유효한'],
  ['That is a valid argument.','valid','타당한'],
  ['We found a little cafe.','little','작은'],
  ['Please add a little sugar.','a little','조금'],
  ['His house is on the right.','on the right','오른쪽에'],
  ['I got on the right line.','right','올바른'],
  ['I got on the right line.','line','노선'],
  ['We booked a single room.','single','일인용의'],
  ['I need a standard room.','standard','일반적인'],
  ['The overhead lights are on.','overhead','머리 위의'],
  ['Our overhead is low.','overhead','간접비'],
  ['The bus broke down.','broke down','고장 나다'],
  ['She asked for a window seat.','window seat','창가 자리'],
  ['Please close the overhead bins.','overhead bins','기내 선반'],
  ['The cabin crew welcomed us.','cabin crew','객실 승무원'],
  ['Try the front desk.','front desk','프런트'],
  ['I forgot my driver’s license.','driver’s license','운전면허증'],
  ['The car ran out of gas.','ran out of gas','기름이 떨어지다'],
  ['Where are my slippers?','slippers','실내화'],
  ['We visited the ancient ruins.','ruins','폐허'],
  ['I keep a food diary.','keep','기록하다'],
  ['I keep passing the same bookstore.','keep','계속하다'],
  ['She kept changing her mind.','kept','계속하다'],
  ['We need to keep our tickets.','keep','보관하다'],
  ['I got on the right line.','got','타다'],
  ['Could we get two more towels?','get','받다'],
  ['I get seasick easily.','get','~해지다'],
  ["There's a scratch on the rear bumper.",'scratch','긁힌 자국'],
  ['It was just a narrow path.','just','단지'],
  ['Can we leave our bags at the front desk and pick them up later?','pick them up','찾으러 가다']
 ])expect.soft(byText(sentence).filter(l=>l.token.toLowerCase().replaceAll("’","'")===token.replaceAll("’","'")&&!l.ambiguous).map(l=>l.item.ko),sentence).toContain(expected)
 expect(byText('I picked them up.').find(l=>l.token==='picked them up')?.ambiguous).toBe(true)
 for(const [slot,term] of [['shop-dryer','hairdryer'],['book-window','window seat'],['book-aisle','aisle seat']]){
  const examples=baseItems.filter(i=>i.slot===slot)
  expect(examples.length).toBeGreaterThan(5)
  for(const item of examples)expect(wordLinks(item).some(l=>l.item.en===term&&!l.ambiguous),item.id).toBe(true)
 }
 const upgrade=findWord('upgrade')!
 expect(inSense(upgrade,'등급을 올리다').ipa).toBe('ʌpˈɡɹeɪd')
 expect(inSense(upgrade,'등급 향상').ipa).toBe('ˈʌpɡɹeɪd')
 expect(legacySenses.get('base-cabin')).toBe('객실')
 for(const [en,variant] of [['hairdryer','hair dryer'],['taillight','tail light'],['copilot','co-pilot'],['phrasebook','phrase book'],['nonsmoking','non-smoking']]){
  expect(findWord(variant)?.en,variant).toBe(en)
  const item=findWord(en)!
  expect(check(item,question(item,'spelling',baseItems),variant)).toBe('correct')
 }
})
