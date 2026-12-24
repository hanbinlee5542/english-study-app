import {expect,it} from 'vitest'
import {emptyMeta,initialProfile,type Item,type Profile} from '../src/domain/model'
import {issuedPersonal,removePersonal} from '../src/domain/personal'
import {question} from '../src/domain/plan'
import {begin,setSession,edit,submit,next,recordsFor} from '../src/domain/session'
import {verify} from '../src/domain/backup'
import {changes,applyPatch,mergeProfiles,editMeta,resolveConflict} from '../src/storage/merge'
import {createLibrary} from '../src/content/bank'

const item:Item={id:'user-own',level:3,grade:1,topic:'직접 추가',en:'Keep it.',ko:'그대로 두세요.',example:'Keep it in the cabinet.'}
const id=item.id
function personal():Profile{
 const profile=initialProfile()
 profile.meta[id]={...emptyMeta(),updated:10,custom:item,saved:true,memo:'private message',tags:['my-tag'],folder:'notes-folder',favorite:true}
 return profile
}

it('S03, D03 — a personal deletion removes the library data and syncs a minimal marker, while unsaving leaves it searchable',()=>{
 const original=personal()
 const library=createLibrary()
 const unsaved=editMeta(original,id,{saved:false})
 expect(library(unsaved.meta)).toContain(item)
 const removed=removePersonal(unsaved,id)
 expect(library(removed.meta)).not.toContain(item)
 expect(removePersonal(removed,id)).toBe(removed)
 expect(removePersonal(removed,'base-apple')).toBe(removed)
 const patch=changes(original,removed)
 expect(Object.keys(patch)).toEqual(['meta/'+id])
 expect(verify(JSON.parse(JSON.stringify(removed)))).toEqual(removed)
 expect(applyPatch(original,patch)).toEqual(removed)
 for(const text of [item.en,item.ko,item.example!,'notes-folder','private message','my-tag']){
  expect(JSON.stringify(removed)).not.toContain(text)
  expect(JSON.stringify(patch)).not.toContain(text)
 }
 expect(editMeta(removed,id,{saved:true})).toBe(removed)
 const invalid=structuredClone(removed)
 invalid.meta[id].saved=true
 expect(()=>verify(invalid)).toThrow()
 invalid.meta[id]=emptyMeta()
 expect(()=>verify(invalid)).toThrow()
})
for(const legacy of [false,true])it('S03 — ongoing sets can finish after the library entry is removed, legacy '+legacy,()=>{
 const original=personal()
 const q=question(item,'write',[])
 if(legacy)delete q.personal
 const session=begin('개인 연습',[q])
 const draft=edit(setSession(original,session),session.id,{draft:'Keep'})
 const removed=removePersonal(draft,id)
 const restored=verify(JSON.parse(JSON.stringify(removed)))
 const prompt=restored.sessions[session.id].queue[0]
 const entry=issuedPersonal(prompt,restored.meta[id])!
 expect(entry.en).toBe(item.en)
 expect(entry.ko).toBe(item.ko)
 expect(entry.example).toBeUndefined()
 expect(restored.sessions[session.id].draft).toBe('Keep')
 const scored=submit(edit(restored,session.id,{draft:item.en}),session.id,q.id,entry)
 const attempt=recordsFor(scored,session.id)[0]
 expect(attempt.result).toBe('correct')
 const finished=next(scored,session.id,attempt.id,[])
 expect(verify(finished).sessions[session.id].finished).toBeTruthy()
 expect(JSON.stringify(finished)).not.toContain('private message')
 expect(JSON.stringify(finished)).not.toContain(item.example!)
})

it('S03, D04 — concurrent edits and a personal deletion offer both versions in either device order',()=>{
 const original=personal()
 const edit=editMeta(original,id,{memo:'new notes'})
 const removed=removePersonal(original,id)
 for(const [a,b] of [[edit,removed],[removed,edit]]){
  const merged=mergeProfiles(a,b,original)
  const copies=Object.values(merged.conflicts)
  expect(copies).toHaveLength(1)
  const incoming=applyPatch(original,changes(original,merged))
  const keepDeleted=resolveConflict(incoming,copies[0],!!a.meta[id].deleted)
  const keepEdited=resolveConflict(incoming,copies[0],!a.meta[id].deleted)
  expect(verify(keepDeleted).meta[id].deleted).toBe(true)
  expect(keepDeleted.meta[id].custom).toBeUndefined()
  expect(verify(keepEdited).meta[id].memo).toBe('new notes')
  expect(keepEdited.meta[id].custom).toEqual(item)
  expect(keepDeleted.conflicts).toEqual({})
 }
})
