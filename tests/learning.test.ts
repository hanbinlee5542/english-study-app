import {it,expect} from 'vitest'
import {verify} from '../src/domain/backup'
import { type Item,emptyMeta,initialProfile,type Profile } from '../src/domain/model'
import { filterItems,plan,question,suggested,useable } from '../src/domain/plan'
import { alignment,check,normalize,solutions } from '../src/domain/grade'
import { buildProgress,summarize,suggestEasy } from '../src/domain/progress'
import { begin,setSession,submit,next,edit,adjust } from '../src/domain/session'

const bank:Item[]=Array.from({length:24},(_,i)=>({en:'word'+i,ko:'단어'+i,topic:'일상',grade:i%7,level:1,id:'w'+i}))
function start(p:Profile=initialProfile(),n=10){
 const s=begin('test',bank.slice(0,n).map(i=>question(i,'spelling',bank)))
 return {p:setSession(p,s),id:s.id}
}
it('A02 keeps the denominator after retries and ignores duplicate submissions',()=>{
 let {p,id}=start()
 const retries:number[]=[]
 for(let i=0;i<20&&!p.sessions[id].finished;i++){
  const s=p.sessions[id],q=s.queue[s.cursor]
  const item=bank.find(i=>i.id===q.item)!
  if(q.retry) retries.push(i)
  const draft=i===0||i===10?'miss':item.en
  p=edit(p,id,{draft,hints:i===2?['첫 글자']:[]})
  p=submit(p,id,q.id,item)
  expect(submit(p,id,q.id,item)).toBe(p)
  const a=p.sessions[id].submitted!
  p=next(p,id,a,bank)
  expect(next(p,id,a,bank)).toBe(p)
 }
 expect(retries).toEqual([4,11])
 const info=buildProgress(p.attempts)
 expect(summarize(info.all)).toMatchObject({primary:10,correct:7,rate:70,hinted:1,fixed:2})
 expect(info.tracks.size).toBe(10)
 expect(info.tracks.get('w0|1')?.card.reps).toBe(1)
 expect(info.wrong).toHaveLength(2)
})
it('R02 suggests Easy only after another set and changes the same review on request',()=>{
 const first=start(initialProfile(),1),item=bank[0],q=first.p.sessions[first.id].queue[0]
 const once=submit(edit(first.p,first.id,{draft:item.en,activeSeconds:3}),first.id,q.id,item,false,100)
 const previous=Object.values(once.attempts)[0]
 const again=start(next(once,first.id,previous.id,bank),1)
 const twice=submit(edit(again.p,again.id,{draft:item.en,activeSeconds:1.2}),again.id,again.p.sessions[again.id].queue[0].id,item,false,86400100)
 const last=twice.attempts[twice.sessions[again.id].submitted!]
 const getTrack=(p:Profile)=>buildProgress(p.attempts).tracks.get(item.id+'|1')!
 const regular=getTrack(twice)
 expect(suggestEasy(getTrack(once),previous)).toBe(false)
 expect(last.rating).toBe(3)
 expect(suggestEasy(regular,last)).toBe(true)
 for(const change of [{duration:0},{duration:4},{hint:true},{retry:1},{assessment:true},{sense:'다른 뜻'},{session:previous.session},{updated:last.time+1}]){
   expect(suggestEasy(regular,{...last,...change})).toBe(false)
 }
 for(const change of [{hint:true},{rating:2 as const},{result:'wrong' as const},{type:'choice' as const},{sense:'다른 뜻'}]){
   expect(suggestEasy({...regular,attempts:[{...previous,...change},last]},last)).toBe(false)
 }
 const changed=adjust(twice,last.id,4)
 const easy=getTrack(changed)
 expect(suggestEasy(easy,changed.attempts[last.id])).toBe(false)
 expect(easy.card.reps).toBe(2)
 expect(+easy.card.due).toBeGreaterThan(+regular.card.due)
 const restored=adjust(changed,last.id,3)
 expect(getTrack(restored).card).toEqual(regular.card)
 expect(suggestEasy(getTrack(restored),restored.attempts[last.id])).toBe(false)
 expect(summarize(easy.attempts)).toMatchObject({primary:2,rate:100})
 const hinted=submit(edit(again.p,again.id,{hints:['첫 글자'],draft:item.en,activeSeconds:1.2}),again.id,again.p.sessions[again.id].queue[0].id,item,false,86400100)
 expect(getTrack(hinted).attempts.at(-1)?.rating).toBe(2)
})
it('A03 separates listening from meaning and graduates after two later sets',()=>{
 let p=initialProfile()
 const i=bank[0]
 for(const [type,draft] of [['choice',i.ko],['listen','뜻 오류'],['listen',i.ko],['listen',i.ko]] as const){
  const q=question(i,type,bank),s=begin('test',[q])
  p=submit(setSession(p,{...s,draft}),s.id,q.id,i,false,1000+Object.keys(p.attempts).length*10000000)
 }
 const info=buildProgress(p.attempts)
 expect(info.tracks.size).toBe(2)
 expect(info.tracks.get('w0|2')?.graduated).toBe(true)
 expect(info.tracks.get('w0|0')?.errors).toHaveLength(0)
})
it('L05 uses six fresh and four reviewed items, with manual ratio override',()=>{
 let {p,id}=start()
 for(const item of bank.slice(0,10)){
  p=submit(edit(p,id,{draft:item.en}),id,p.sessions[id].queue[p.sessions[id].cursor].id,item)
  p=next(p,id,p.sessions[id].submitted!,bank)
 }
 const options={pool:bank,progress:buildProgress(p.attempts),meta:p.meta,size:10,types:['spelling' as const],ratio:-1}
 expect(plan(options)).toMatchObject({fresh:6,reviews:4,adjusted:false})
 expect(plan({...options,ratio:80})).toMatchObject({fresh:2,reviews:8})
 expect(filterItems(bank,{...p.prefs.config,topic:'기술'})).toHaveLength(0)
})
it('F01 recognizes contractions and flags missing words and negation',()=>{
 expect(normalize("I’m hungry!")).toBe('i am hungry')
 expect(normalize('1.5')).toBe('1.5')
 const item={...bank[0],en:"I can't go.",level:3}
 expect(check(item,question(item,'write',bank),'I can go')).toBe('wrong')
 expect(check(item,question(item,'write',bank),'I cannot go')).toBe('correct')
 expect(alignment('I go','I cannot go')[1]).toMatchObject({type:'missing',to:'cannot'})
})
it('F02 excludes uncertain translations from automatic accuracy',()=>{
 let {p,id}=start(initialProfile(),1)
 p.sessions[id].queue[0].type='meaning'
 p=submit(edit(p,id,{draft:'다른 뜻'}),id,p.sessions[id].queue[0].id,bank[0])
 expect(summarize(Object.values(p.attempts)).rate).toBeNull()
 expect(buildProgress(p.attempts).tracks.size).toBe(0)
 p=adjust(p,p.sessions[id].submitted!,3)
 expect(buildProgress(p.attempts).tracks.size).toBe(1)
})
it('F01 respects strict mode and the tense of common contractions',()=>{
 for(const [a,b] of [
   ["I'd like a ticket.","I would like a ticket."],
   ["I'd known him for years.","I had known him for years."],
   ["It’ll rain.","It will rain."],
   ["I'd already reset the device.","I had already reset the device."],
   ["I'd already know.","I would already know."],
   ["I'd already shut the door.","I had already shut the door."],
   ["I'd already set the alarm.","I had already set the alarm."],
   ["You'd been busy.","You had been busy."],
   ["I'd set the alarm if I were you.","I would set the alarm if I were you."],
   ["We'd need two more chairs.","We would need two more chairs."],
   ["She’s been busy.","She has been busy."],
   ["We’d originally agreed.","We had originally agreed."],
   ["If I'd read the letter, I'd know.","If I had read the letter, I would know."],
   ["She’d already rewritten it.","She had already rewritten it."],
   ["She’d actually need more time.","She would actually need more time."],
   ["I’d never come here before.","I had never come here before."],
   ["I’d come if I could.","I would come if I could."],
   ["He’s already left.","He has already left."],
   ["She’s finished her book.","She has finished her book."],
   ["She's read my notes.","She has read my notes."],
   ["He’s gone to work.","He has gone to work."],
   ["She’s really tired.","She is really tired."],
   ["He's known for his cooking.","He is known for his cooking."],
   ["It's already closed.","It is already closed."],
   ["It’s made of wood.","It is made of wood."],
   ["He's eaten lunch.","He has eaten lunch."],
   ["Let's go!", "Let us go."],
   ["I can not forget it.", "I cannot forget it."]
 ])expect(normalize(a)).toBe(normalize(b))
 const item={...bank[0],level:4,en:'There are two apples.'}
 const q=question(item,'write',bank)
 expect(check(item,q,'There are 2 apples!')).toBe('correct')
 expect(check(item,q,'There are 2 apples!',true)).toBe('self')
 expect(check(item,q,'There are 3 apples.')).toBe('wrong')
 expect(check(item,q,'There are three apples.')).toBe('wrong')
 expect(check(item,q,'There is a pair of apples.')).toBe('self')
 const n={...item,en:'This costs 1,000 dollars.'}
 expect(check(n,q,'This costs 1000 dollars.')).toBe('correct')
 expect(check(n,q,'This costs 1.00 dollars.')).toBe('wrong')
 expect(check({...n,en:'This is free.'},q,"You don't have to pay.")).toBe('self')
 expect(check({...bank[0],en:'one'},question(bank[0],'spelling',bank),'1')).toBe('wrong')
})
it('F01, P04, P07 keeps reviewed spellings consistent across writing, blanks, dictation and speech',()=>{
 const item={...bank[0],level:4,en:'Our neighbors traveled to the theater.'}
 const british='Our neighbours travelled to the theatre.'
 for(const type of ['write','dictate','speak','repeat','describe'] as const){
  const q=question(item,type,bank)
  expect(check(item,q,british),type).toBe('correct')
  expect(check(item,q,british,true),type).toBe(type==='repeat'||type==='speak'?'correct':type==='dictate'?'wrong':'self')
 }
 const blank={...question(item,'blank',bank),gap:1}
 expect(check(item,blank,'neighbours')).toBe('correct')
 expect(check(item,blank,'neighbour')).toBe('wrong')
 expect(check(item,blank,'neighbours',true)).toBe('wrong')
 const input='Our neighbours travelled to the park.'
 const diff=alignment(input,item.en)
 expect(diff.filter(d=>d.type!=='same')).toEqual([{from:'park',to:'theater',type:'typo'}])
 expect(diff[1]).toEqual({from:'neighbours',to:'neighbors',type:'same'})
 expect(alignment(input,item.en,false,true).filter(d=>d.type!=='same')).toHaveLength(3)
 expect(alignment('colour','color',true).find(d=>d.type!=='same')).toEqual({from:'u',to:'',type:'extra'})
 expect(check({...item,en:"They don't like this color."},question(item,'write',bank),'They like this colour.')).toBe('wrong')
})
it('F01 never merges ambiguous homographs, arbitrary word boundaries or similar strings',()=>{
 const item={...bank[0],level:4}
 const dictation=question(item,'dictate',bank)
 for(const [target,answer] of [
  ['I love practice.','I love practise.'],['Please resume.','Please résumé.'],
  ['The tire is flat.','The tyre is flat.'],['Time to work out.','Time to workout.'],
  ['I will organize it.','I will organised it.'],['Try this color.','Try this xcolour.'],
  ['We saw the analyses.','We saw the analyzes.'],['It says OK.','It says Oklahoma.']
 ])expect(check({...item,en:target},dictation,answer),answer).toBe('wrong')
 expect(check({...item,en:'A gray cat.'},dictation,'A grey cat.')).toBe('correct')
 expect(check({...item,en:'A grey cat.'},dictation,'A gray cat.')).toBe('correct')
})
it('P04 accepts alternatives sharing the entire blank context and no other parts',()=>{
 const item={...bank[0],level:4,en:'Please call me tomorrow.',alt:['Please phone me tomorrow.','Please get in touch with me tomorrow.','Call me tomorrow.']}
 const q={...question(item,'blank',bank),gap:1}
 expect(solutions(item,q)).toEqual(['call','phone','get in touch with'])
 expect(check(item,q,'phone')).toBe('correct')
 expect(check(item,q,'get in touch with')).toBe('correct')
 expect(check(item,q,'me')).toBe('wrong')
})
it('R03 a spelling retry cannot resolve a separate listening mistake on the same word',()=>{
 const item=bank[0]
 const s=begin('두 영역',[question(item,'spelling',bank),question(item,'dictate',bank)])
 let p=setSession(initialProfile(),s)
 const attempt=(draft:string)=>{
   const current=p.sessions[s.id]
   const q=current.queue[current.cursor]
   p=submit(edit(p,s.id,{draft}),s.id,q.id,item)
   p=next(p,s.id,p.sessions[s.id].submitted!,bank)
 }
 attempt('bad')
 attempt('bad')
 expect(p.sessions[s.id].queue.slice(2).map(q=>q.type)).toEqual(['spelling','dictate'])
 attempt(item.en)
 attempt('bad again')
 const stats=summarize(buildProgress(p.attempts).all)
 expect(stats.unresolved.map(a=>a.type)).toEqual(['dictate'])
 expect(stats).toMatchObject({fixed:1,primary:2,correct:0})
})
it('P11 excludes illustrations that are no longer in the catalogue from new lessons',()=>{
 const item={...bank[0],level:3,picture:'removed-scene'}
 expect(useable(item,'describe')).toBe(false)
 expect(useable({...item,picture:'coffee'},'describe')).toBe(true)
 expect(useable({...item,picture:'constructor'},'describe')).toBe(false)
 expect(useable(item,'write')).toBe(true)
})
it('L04, L05 preserves scarce picture slots and reports exact substitutions',()=>{
 const items=bank.map((i,n)=>({...i,en:i.en+' works.',picture:n===23?'sun':undefined,level:3}))
 const progress=buildProgress({})
 const options={pool:items,progress,meta:{},types:['choice' as const,'describe' as const],size:10,ratio:-1,grade:0}
 const result=plan(options)
 expect(result).toMatchObject({replaced:-4,reviews:0,fresh:10})
 expect(result.rows.filter(r=>r.type==='describe').map(r=>r.item.id)).toEqual(['w23'])
 expect(result.rows.filter(r=>r.type==='choice')).toHaveLength(9)
 expect(plan({...options,pool:items.slice(0,3)})).toMatchObject({fresh:3,reviews:0,replaced:0})
})
it('L04, L05 repeats the weighted beginner sequence and balances picture prompts without displacing reviews',()=>{
 const options={pool:bank,progress:buildProgress({}),meta:{},types:suggested(1),size:suggested(1).length*2,ratio:-1}
 expect(plan(options).rows.map(r=>r.type)).toEqual([...suggested(1),...suggested(1)])
 const pool=bank.map((item,i)=>({...item,en:item.en+' works.',level:3,picture:i%2?'sun':undefined}))
 const types=['choice' as const,'describe' as const,'order' as const]
 const allPictures=pool.filter(i=>i.picture)
 for(const size of [3,6,9])for(const source of [allPictures,pool]){
   const result=plan({...options,pool:source,types,size})
   expect(result.rows.map(r=>r.type)).toEqual(Array.from({length:size},(_,i)=>types[i%3]))
   expect(result.rows.every(r=>r.type!=='describe'||r.item.picture)).toBe(true)
   expect(new Set(result.rows.map(r=>r.item.id)).size).toBe(size)
 }
 const queue=pool.slice(0,4).map(i=>question(i,'write',pool))
 const session=begin('due',queue)
 let profile=setSession(initialProfile(),session)
 for(const q of queue){
   profile=submit(edit(profile,session.id,{draft:'wrong'}),session.id,q.id,pool.find(i=>i.id===q.item)!,true,100)
   profile=next(profile,session.id,profile.sessions[session.id].submitted!,pool)
 }
 const progress=buildProgress(profile.attempts)
 const result=plan({...options,pool,types:['write','describe'],size:10,progress,ratio:40})
 expect(result).toMatchObject({fresh:6,reviews:4,scheduled:4,replaced:0})
 expect(result.rows.filter(r=>progress.history.has(r.item.id)).map(r=>r.type)).toEqual(Array(4).fill('write'))
 expect(result.rows.filter(r=>r.type==='describe')).toHaveLength(5)
 expect(new Set(result.rows.map(r=>r.item.id)).size).toBe(10)
})
it('L05 rotates task types across unlimited refills for a single expression, ignoring retries and voice fallbacks',()=>{
 const item=bank[0],types=['choice' as const,'spelling' as const,'meaning' as const]
 const s=begin('solo',[question(item,'choice',bank)],'endless',[item.id],types,0)
 let p=setSession(initialProfile(),s)
 for(let n=0;n<9;n++){
  const q=p.sessions[s.id].queue[n]
  expect(q.type).toBe(types[n%3])
  const draft=q.type==='spelling'?item.en:item.ko
  p=submit(edit(p,s.id,{draft}),s.id,q.id,item,false,500+n)
  p=next(p,s.id,p.sessions[s.id].submitted!,bank,500+n)
 }
 expect(p.sessions[s.id].total).toBe(10)
 const fallback={...question(item,'choice',bank),backup:'listen' as const}
 const prior=[fallback,{...fallback,retry:1}]
 const rows=plan({pool:[item],types:['listen','spelling','choice'],size:1,prior,progress:buildProgress({}),meta:{},ratio:0}).rows
 expect(rows[0].type).toBe('spelling')
})
it('R05 keeps words marked known below fresh words but allows due reviews',()=>{
 const {id,p}=start()
 const item=bank[0]
 const meta={[item.id]:{...emptyMeta(),known:true}}
 const options={pool:bank,meta,types:['spelling' as const],size:1,ratio:100,grade:0}
 const high=plan({...options,progress:buildProgress({})})
 expect(high.rows[0].item.id).not.toBe(item.id)
 const missed=submit(edit(p,id,{draft:'error'}),id,p.sessions[id].queue[0].id,item,false,100)
 const revisiting=plan({...options,progress:buildProgress(missed.attempts)})
 expect(revisiting.rows[0].item.id).toBe(item.id)
})
it('L04, L05 balances equally ranked topics, defers recent patterns and respects narrow queries',()=>{
 const pool=Array.from({length:90},(_,i)=>({...bank[0],id:'p'+i,topic:i<80?'음식':i%2?'여행':'학교',pattern:'f'+i,slot:'s'+i}))
 const options={pool,size:3,meta:{},ratio:-1,types:['choice' as const],progress:buildProgress({})}
 for(let i=0;i<12;i++){
  const result=plan(options)
  expect(new Set(result.rows.map(r=>r.item.topic)).size).toBe(3)
 }
 const item=pool[0]
 const s=begin('recent',[question(item,'spelling',pool)])
 const p=submit(edit(setSession(initialProfile(),s),s.id,{draft:item.en}),s.id,s.queue[0].id,item)
 const many=pool.map((i,n)=>n===1?{...i,pattern:item.pattern}:n===2?{...i,slot:item.slot}:i)
 const result=plan({...options,pool:many,progress:buildProgress(p.attempts),size:87,ratio:0})
 expect(result.rows).toHaveLength(87)
 expect(result.rows.every(r=>r.item.slot!==item.slot&&r.item.pattern!==item.pattern)).toBe(true)
 const same=pool.slice(0,12).map(i=>({...i,slot:'same'}))
 expect(plan({...options,pool:same,size:10}).rows).toHaveLength(10)
})
it('L05 a continuing set keeps the original grade and topic across reload without storing every available ID',()=>{
 const pool=bank.map((i,n)=>({...i,grade:n%2,topic:n%3===0?'기술':'일상'}))
 const s=begin('기술',[question(pool[0],'spelling',pool)],'endless',[],['spelling'],0)
 s.criteria={...initialProfile().prefs.config,topic:'기술',grade:0,size:0,types:['spelling']}
 let p=setSession(initialProfile(),s)
 for(let n=0;n<15;n++){
   const session=p.sessions[s.id],q=session.queue[session.cursor]
   const item=pool.find(i=>i.id===q.item)!
   expect(item).toMatchObject({topic:'기술',grade:0})
   expect(q.type).toBe('spelling')
   if(n)expect(session.queue[session.cursor-1].item).not.toBe(item.id)
   p=submit(edit(p,s.id,{draft:item.en}),s.id,q.id,item)
   p=verify(next(p,s.id,p.sessions[s.id].submitted!,pool))
 }
 expect(p.sessions[s.id].pool).toEqual([])
 expect(p.sessions[s.id].finished).toBe(0)
})
it('R04 counts local learning dates for mastery and independent sessions for long-term memory',async()=>{
 const {masteryOf}=await import('../src/domain/progress')
 const i=bank[0]
 const q=question(i,'spelling',bank),s=begin('run',[q])
 const sample=Object.values(submit(setSession(initialProfile(),{...s,draft:i.en}),s.id,q.id,i).attempts)[0]
 const record=(day:number,session=String(day),hint=false)=>({...sample,session,time:day*86400000,hint})
 const a=record(1),b=record(3),c=record(10),d=record(40),e=record(41)
 expect([[],[a],[a,b],[a,b,c],[a,b,c,d],[a,b,c,d,e]].map(masteryOf)).toEqual([0,2,3,4,5,5])
 expect(masteryOf([a,b,c,record(11)])).toEqual(4)
 expect(masteryOf([a,b,record(10,'1')])).toEqual(4)
 expect(masteryOf([a,b,c,record(40,'1')])).toEqual(4)
 expect(masteryOf([a,b,c,d,record(41,'41',true),record(42)])).toEqual(2)
 expect(masteryOf([a,b,c,d,{...e,rating:1,result:'wrong'},{...record(42),rating:1,result:'revealed'}])).toBe(1)
})
it('R06 a second question in the failed set and hinted answers do not count toward graduation',()=>{
 const item=bank[0]
 const q=question(item,'spelling',bank),s=begin('run',[q])
 const sample=Object.values(submit(setSession(initialProfile(),{...s,draft:item.en}),s.id,q.id,item).attempts)[0]
 const log:Profile['attempts']={}
 function attempt(session:string,result:'correct'|'wrong'='correct',hint=false){
   const id=String(Object.keys(log).length+1)
   log[id]={...sample,id,qid:id,session,time:+id*1000,hint,result,rating:result==='wrong'?1:hint?2:3}
   return buildProgress(log).tracks.get(item.id+'|1')!.graduated
 }
 expect(attempt('A','wrong')).toBe(false)
 expect(attempt('A')).toBe(false)
 expect(attempt('B')).toBe(false)
 expect(attempt('C','correct',true)).toBe(false)
 expect(attempt('D')).toBe(false)
 expect(attempt('E')).toBe(true)
 expect(attempt('F','wrong')).toBe(false)
})
it('R06 matches the date and type on the same answer and keeps the historical meaning after a personal edit',async()=>{
 const {correction,reviewRows}=await import('../src/domain/review')
 const {dateKey}=await import('../src/domain/model')
 const item:Item={id:'user-morning',en:'early morning',ko:'이른 아침',level:2,grade:1,topic:'내 자료'}
 let p=initialProfile()
 const first=new Date(2026,1,1,12).getTime()
 const second=first+86400000
 for(const type of ['listen','dictate'] as const){
   const q=question(item,type,[item,...bank.map(b=>({...b,level:2}))]),s=begin('review',[q])
   p=submit(setSession(p,{...s,draft:type==='listen'?'오전 늦게':'early evening'}),s.id,q.id,item,false,type==='listen'?first:second)
 }
 const now={...item,ko:'이른 아침 시간'}
 p.meta[item.id]={...emptyMeta(),custom:now,saved:true}
 const track=buildProgress(p.attempts).wrong
 const filter={date:dateKey(first),kind:'dictate',query:'',level:'',skill:'',star:false}
 const search=()=>reviewRows(track,p,new Map([[item.id,now]]),true,filter)
 expect(search()).toHaveLength(0)
 filter.kind='listen'
 filter.query='오전 늦게'
 const result=search()[0]
 expect(result.selected.type).toBe('listen')
 expect(result.errors).toHaveLength(1)
 expect(correction(p,result.item,result.selected).answer).toBe('이른 아침')
 expect(result.item.ko).toBe('이른 아침 시간')
})
