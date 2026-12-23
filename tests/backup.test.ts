import {test,expect} from 'vitest'
import {initialProfile,emptyMeta,uid,type Profile,type Item} from '../src/domain/model'
import {question} from '../src/domain/plan'
import {begin,edit,submit,setSession,askedItem} from '../src/domain/session'
import {baseItems} from '../src/content/bank'
import {verify} from '../src/domain/backup'
import {applyPatch} from '../src/storage/merge'

const item:Item={id:'user-'+uid(),en:'cocoa',ko:'코코아',grade:1,level:1,topic:'내 자료'}
const custom={...emptyMeta(),saved:true,custom:item}
const q=question(item,'choice',[item,...baseItems])
const other=baseItems.find(i=>i.level===3)!
const ordered=question(other,'order',baseItems)
const s=begin('내 문제',[q,ordered])
const source=initialProfile()
source.meta[item.id]=custom
const profile=submit(edit(setSession(source,s),s.id,{draft:item.ko}),s.id,q.id,item)
const answer=Object.values(profile.attempts)[0]
const catalog=new Map(baseItems.map(i=>[i.id,i]))

test('D05 changed personal translations apply only to new sets, even after export and restore',()=>{
 const updated={...item,ko:'다른 뜻'}
 const imported=verify(JSON.parse(JSON.stringify({...profile,meta:{[item.id]:{...custom,custom:updated}}})),catalog)
 expect(askedItem(updated,imported.sessions[s.id].queue[0]).ko).toBe('코코아')
 expect(question(updated,'choice',[updated,...baseItems]).personal?.ko).toBe('다른 뜻')
 const reset=setSession(imported,s)
 const next=submit(edit(reset,s.id,{draft:'코코아'}),s.id,q.id,updated)
 expect(next.attempts[next.sessions[s.id].submitted!].result).toBe('correct')
})
test('D05 malformed linked records fail verification before storage',()=>{
 const corrupt:((p:Profile)=>void)[]=[
   p=>p.sessions[s.id].queue[1].id=q.id,
   p=>p.sessions[s.id].queue[1].words.fill(0),
   p=>p.sessions[s.id].queue[0].choices.fill('중복'),
   p=>p.sessions[s.id].queue[0].choices=['보기1','보기2','보기3','보기4'],
   p=>p.sessions[s.id].order=[0],
   p=>p.sessions[s.id].submitted='missing',
   p=>p.sessions[s.id].total=100,
   p=>p.sessions[s.id].cursor=13,
   p=>p.attempts[answer.id].id=uid(),
   p=>p.attempts[answer.id].qid='different',
   p=>p.attempts[answer.id].item='base-apple',
   p=>p.attempts[answer.id].session=uid(),
   p=>p.attempts[answer.id].type='speak',
   p=>p.sessions[s.id].poolSenses={unknown:'뜻'},
   p=>p.meta[item.id].custom!.id='base-unknown',
   p=>{delete p.meta[item.id]},
   p=>p.conflicts['copy']={id:'copy',item:'absent',version:emptyMeta()},
   p=>p.seconds['2025-02-29-invalid']=800,
   p=>p.seconds['malformed']=5
 ]
 for(const mutate of corrupt){
  const backup=structuredClone(profile)
  mutate(backup)
  expect(()=>verify(backup,catalog),mutate.toString()).toThrow()
 }
 expect(verify(profile,catalog)).toEqual(profile)
 expect(()=>applyPatch(profile,{['sessions/'+s.id]:{...s,queue:[q,q]}})).toThrow()
})
test('D03–05 retained history can include two legitimate branches and offline public entries',()=>{
 const branch={...answer,id:uid(),qid:uid(),item:'base-offline'}
 const result=verify({...profile,attempts:{...profile.attempts,[branch.id]:branch}})
 expect(Object.keys(result.attempts)).toHaveLength(2)
})
