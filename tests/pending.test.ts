import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {initialProfile,emptyMeta} from '../src/domain/model'
import {begin,edit,setSession,submit} from '../src/domain/session'
import {baseItems} from '../src/content/bank'
import {question} from '../src/domain/plan'
import {editMeta} from '../src/storage/merge'
import {discardAccountDraft,discardPending,recoverPending,retainPending} from '../src/storage/pending'

const item=baseItems[0]
const q=question(item,'spelling',baseItems)
const lesson=begin('이어서 학습',[q])
const disk={profile:setSession(initialProfile(),lesson),revision:6,generation:'first'}
const edited=edit(disk.profile,lesson.id,{draft:item.en,hints:['글자']})
const values=new Map<string,string>()
beforeEach(()=>{
 values.clear()
 vi.stubGlobal('sessionStorage',{
  getItem:(key:string)=>values.get(key)??null,
  setItem:(key:string,v:string)=>values.set(key,v),
  removeItem:(key:string)=>values.delete(key)
 })
})
afterEach(()=>vi.unstubAllGlobals())

it('L06 resumes drafts and hints until the same revision is persisted',()=>{
 retainPending('guest',disk,edited)
 expect(recoverPending('guest',disk)).toEqual(edited)
 expect(values.size).toBe(1)
 const saved={...disk,profile:edited,revision:disk.revision+1}
 expect(recoverPending('guest',saved)).toBe(edited)
 expect(values.size).toBe(0)
})

it('D02, D05 never replay pending entries into a different account or across a reset',()=>{
 retainPending('first',disk,edited)
 expect(recoverPending('second',disk)).toBe(disk.profile)
 expect(values.size).toBe(0)
 retainPending('guest',disk,edited)
 expect(recoverPending('guest',{...disk,generation:'new'})).toBe(disk.profile)
 retainPending('guest',disk,edited)
 expect(recoverPending('guest',{...disk,revision:5})).toBe(disk.profile)
 expect(values.size).toBe(0)
})

it('D03 recovers a pending submission once, leaving newer independent preferences intact',()=>{
 const answer=submit(edited,lesson.id,q.id,item)
 const next=initialProfile()
 const remote={...disk.profile,prefs:{...next.prefs,goal:60,updated:Date.now()}}
 retainPending('guest',disk,answer)
 const result=recoverPending('guest',{...disk,profile:remote,revision:7})
 expect(Object.keys(result.attempts)).toHaveLength(1)
 expect(result.sessions[lesson.id].submitted).toBe(answer.sessions[lesson.id].submitted)
 expect(result.prefs.goal).toBe(60)
 expect(recoverPending('guest',{...disk,profile:result,revision:8})).toBe(result)
 expect(values.size).toBe(0)
})

it('D04 keeps two independently edited notes, and excludes unrelated private data from the tab copy',()=>{
 const before=editMeta(disk.profile,'one',{saved:true,memo:'처음'},undefined,10)
 const profile=editMeta(before,'two',{saved:true,memo:'unrelated private entry'},undefined,15)
 const saved={...disk,profile}
 const local=editMeta(profile,'one',{memo:'here'},undefined,20)
 const remote=editMeta(profile,'one',{memo:'there'},undefined,21)
 retainPending('guest',saved,local)
 expect([...values.values()][0]).not.toContain('unrelated private entry')
 const recovered=recoverPending('guest',{...saved,profile:remote,revision:7})
 expect(recovered.meta.one.memo).toBe('there')
 expect(Object.values(recovered.conflicts).map(c=>c.version.memo)).toEqual(['here'])
 expect(recovered.meta.two.memo).toBe('unrelated private entry')
 discardPending()
 expect(values.size).toBe(0)
})

it('D06 handles malformed pending data and denied session storage without changing the verified profile',()=>{
 retainPending('guest',disk,edited)
 const key=[...values.keys()][0]
 values.set(key,'incomplete')
 expect(recoverPending('guest',disk)).toBe(disk.profile)
 values.set(key,JSON.stringify({user:'guest',...disk,patch:{'meta/__proto__':emptyMeta()}}))
 expect(recoverPending('guest',disk)).toBe(disk.profile)
 vi.stubGlobal('sessionStorage',undefined)
 retainPending('guest',disk,edited)
 expect(recoverPending('guest',disk)).toBe(disk.profile)
})
it('D02, L06 keeps the last account edit across an interim guest load and vice versa',()=>{
 const guest=edit(disk.profile,lesson.id,{draft:'temporary guest draft'})
 retainPending('first',disk,edited)
 expect(recoverPending('guest',disk)).toBe(disk.profile)
 retainPending('guest',disk,guest)
 expect(values.size).toBe(2)
 expect(recoverPending('first',disk)).toEqual(edited)
 discardPending('first')
 expect(recoverPending('guest',disk)).toEqual(guest)
 expect(recoverPending('first',disk)).toBe(disk.profile)
 discardPending('guest')
 expect(values.size).toBe(0)
})
it('L06 migrates guest input saved in the pre-recovery tab slot',()=>{
 retainPending('guest',disk,edited)
 const saved=[...values.values()][0]
 values.clear()
 values.set('dayling.pending.v1',saved)
 expect(recoverPending('first',disk)).toBe(disk.profile)
 expect(recoverPending('guest',disk)).toEqual(edited)
 expect(values.size).toBe(1)
 discardPending()
 expect(values.size).toBe(0)
})

it('D05 removes only the erased account draft and preserves a legacy guest copy',()=>{
 retainPending('guest',disk,edited)
 const saved=[...values.values()][0]
 values.clear()
 values.set('dayling.pending.v1',saved)
 discardAccountDraft('legacy-deleted')
 expect(recoverPending('guest',disk)).toEqual(edited)
 retainPending('first-deleted',disk,edited)
 discardAccountDraft('second-deleted')
 expect(recoverPending('first-deleted',disk)).toEqual(edited)
 discardAccountDraft('first-deleted')
 retainPending('first-deleted',disk,edited)
 expect(values.size).toBe(1)
 expect(recoverPending('first-deleted',disk)).toBe(disk.profile)
 expect(recoverPending('guest',disk)).toEqual(edited)
})
