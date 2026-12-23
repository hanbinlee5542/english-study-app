import { it,expect } from 'vitest'
import { type Item,initialProfile,type Profile } from '../src/domain/model'
import { filterItems,plan,question } from '../src/domain/plan'
import { alignment,check,normalize } from '../src/domain/grade'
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
