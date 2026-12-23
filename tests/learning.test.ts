import {it,expect} from 'vitest'
import {verify} from '../src/domain/backup'
import { type Item,emptyMeta,initialProfile,type Profile } from '../src/domain/model'
import { filterItems,plan,question } from '../src/domain/plan'
import { alignment,check,normalize,solutions } from '../src/domain/grade'
import { buildProgress,summarize } from '../src/domain/progress'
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
   ["We'd need two more chairs.","We would need two more chairs."],
   ["She’s been busy.","She has been busy."],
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
