import {expect,it} from 'vitest'
import {readFileSync} from 'node:fs'
import {readFrameEdits} from '../scripts/frame-edits'
import {decodeLessons} from '../src/content/lessons'
import {actionFor} from '../src/content/anchors'
import {verify} from '../src/domain/backup'
import {editionOf,issuedEdition} from '../src/domain/editions'
import {asWords,check} from '../src/domain/grade'
import {initialProfile,type Item} from '../src/domain/model'
import {question} from '../src/domain/plan'
import {reviewQuestion} from '../src/domain/replay'
import {correction} from '../src/domain/review'
import {askedItem,begin,edit,next,setSession,submit} from '../src/domain/session'

const items=decodeLessons(readFileSync('public/data/lessons.bin'))
const catalog=new Map(items.map(i=>[i.id,i]))
const item=(key:string)=>catalog.get('drill:'+key)!
const old=(entry:Item)=>issuedEdition(entry,{})

it('C02 keeps the previous wording for each edit group and rejects stale corrections',()=>{
 const original={en:'I will read this next.',ko:'다음에 이걸 읽을게요.',literal:'',alt:''}
 const edits=readFrameEdits([
  '@1','task|text|en|this next|this later','task|text|ko|다음에|나중에',
  '@2','task|text|en|read|finish','task|text|ko|읽을게요|끝낼게요'
 ])
 expect(edits.apply('task','different',original)).toBe(original)
 expect(()=>edits.check()).toThrow(/task:text/)
 const current=edits.apply('task','text',original)
 expect(current).toMatchObject({en:'I will finish this later.',ko:'나중에 이걸 끝낼게요.'})
 expect(edits.previous['task:text']).toEqual([original,{...original,en:'I will read this later.',ko:'나중에 이걸 읽을게요.'}])
 expect(()=>edits.check()).not.toThrow()
 for(const input of [
  ['@1','x|y|ko|벌써 |이제 '],['@1',' x|y|en|one|two'],
  ['@2'],['x|y|en|one|two'],['@1','x|y|id|one|two'],['@1','x|y|en|one|two','x|y|en|one|three']
 ])expect(()=>readFrameEdits(input)).toThrow()
 expect(()=>readFrameEdits(['@1','x|y|en|gone|text']).apply('x','y',original)).toThrow(/x:y/)
})

it('C01, C02 keeps a single searchable entry and preserves action, meaning, chunks and alternatives',()=>{
 const revised=items.filter(i=>editionOf(i)>0)
 expect(revised.length).toBeGreaterThanOrEqual(38)
 expect(catalog.size).toBe(items.length)
 for(const current of revised){
  const prior=old(current)
  expect(prior.id).toBe(current.id)
  expect(editionOf(prior)).toBe(0)
  expect(actionFor(prior)).toEqual(actionFor(current))
  for(const version of [prior,current]){
   if(version.chunks)expect(version.chunks.map(chunk=>chunk[0]).join(' ')).toBe(version.en)
   const q=question(version,'write',items)
   expect(askedItem(current,q)).toBe(version)
   for(const answer of [version.en,...(version.alt??[])])expect(check(version,q,answer),version.id).toBe('correct')
  }
 }
 const current=item('task-next:study-chapter')
 expect(current).toMatchObject({en:"I'll read the next chapter after that.",ko:'그러고 나서 제가 다음 장을 읽을게요.'})
 expect(old(current)).toMatchObject({en:"I'll read the next chapter next.",ko:'다음에는 제가 다음 장을 읽을게요.'})
 const other=item('task-next:study-page')
 expect(other.en).toBe("I'll read the first page next.")
 expect(old(other)).toBe(other)
 expect(item('task-before:study-page').alt).toEqual(['Remember to read the first page before anything else.'])
 expect(item('office-switch:work-meal').chunks?.at(-1)?.[1]).toContain('정오 전에')
 expect(old(item('office-switch:work-meal')).chunks?.at(-1)?.[1]).toContain('점심 전에')
 expect(item('order-late:fries').en).toBe('Do you know if I can still order a serving of fries?')
 expect(item('menu-price:oat-latte').en).toBe('How much is a latte with oat milk, including tax?')
})

it('D05, L06 restores word order in both editions and grades each answer against its original wording',()=>{
 const current=item('task-next:study-chapter')
 for(const entry of [old(current),current]){
  const q=question(entry,'order',items)
  expect(q.edition).toBe(entry===current?1:undefined)
  const s=begin('배열 복원',[q])
  const profile=edit(setSession(initialProfile(),s),s.id,{order:asWords(entry.en).map((_,i)=>i)})
  const restored=verify(JSON.parse(JSON.stringify(profile)),catalog)
  const saved=submit(restored,s.id,q.id,current,false,Date.now(),items)
  const [a]=Object.values(saved.attempts)
  expect(a.answer).toBe(entry.en)
  expect(a.result).toBe('correct')
  expect(a.edition).toBe(q.edition)
  expect(correction(saved,current,a).original).toBe(entry)
  expect(correction({...saved,sessions:{}},current,a).original).toBe(entry)
  expect(verify(saved,catalog).sessions[s.id].submitted).toBe(a.id)
  const wrongEdition={...q,edition:entry===current?undefined:1}
  expect(()=>verify(edit(profile,s.id,{queue:[wrongEdition]}),catalog)).toThrow('문장 길이')
 }
})

it('D03, R03 repeats the old blank within the same set and chooses a new blank after a revision',()=>{
 const current=item('task-next:study-chapter')
 const prior=old(current)
 const q={...question(prior,'blank',items),gap:5,gapLength:undefined}
 const s=begin('마무리 복습',[q])
 const p=edit(setSession(initialProfile(),s),s.id,{draft:'incorrect'})
 const marked=submit(p,s.id,q.id,current,false,Date.now(),items)
 const [a]=Object.values(marked.attempts)
 expect(a.result).toBe('wrong')
 expect(correction(marked,current,a).answer).toMatch(/next/i)
 const retry=next(marked,s.id,a.id,items)
 const last=retry.sessions[s.id].queue.at(-1)!
 expect(last.retry).toBe(2)
 expect(askedItem(current,last)).toBe(prior)
 expect(reviewQuestion(marked,current,a)).toEqual({item:current,type:'blank'})
 expect(reviewQuestion(marked,prior,a)).toMatchObject({gap:5})
})
it('Pre-A1 distinguishes carrying a drawing from asking for a photograph',()=>{
 const current=item('object-lend:mine-picture')
 const prior=old(current)
 expect(current).toMatchObject({en:'Take my drawing.',ko:'제 그림을 가져가세요.',grade:0})
 expect(prior.en).toBe('Take my picture.')
 expect(askedItem(current,question(prior,'write',items))).toBe(prior)
 expect(check(current,question(current,'dictate',items),prior.en)).toBe('wrong')
 expect(check(prior,question(prior,'dictate',items),prior.en)).toBe('correct')
})
