import {expect,it} from 'vitest'
import {receiveChanges,type ExchangePage} from '../src/storage/downloads'
import {applyPatch,type Patch} from '../src/storage/merge'
import {initialProfile,emptyMeta} from '../src/domain/model'

const newer=(revision:number,documents:Patch,next_key?:string):ExchangePage=>({accepted:false,revision,documents,next_key})
const memo=(value:string)=>({...emptyMeta(),saved:true,memo:value,updated:1})

it('D03 fetches all pages once and sends local changes with the initial call only',async()=>{
 const sent:Patch[]=[]
 const read:number[]=[]
 const changes={'meta/a':memo('수정 중')}
 const result=await receiveChanges(2,changes,async(key,patch)=>{
  sent.push(patch)
  if(key===null)return newer(3,{'meta/a':memo('첫 항목')},'meta/a')
  if(key==='meta/a')return newer(3,{'meta/b':memo('둘째 항목')},'meta/b')
  return newer(3,{'meta/c':memo('셋째 항목')})
 },n=>read.push(n))
 expect(sent).toEqual([changes,{},{}])
 expect(read).toEqual([1,2])
 const received=applyPatch(initialProfile(),result.documents)
 expect(Object.values(received.meta).map(v=>v.memo)).toEqual(['첫 항목','둘째 항목','셋째 항목'])
})

it('D04 — a moving revision restarts the read without re-sending a write or keeping stale pages',async()=>{
 const responses=[
  newer(2,{'meta/old':memo('이전 버전')},'meta/old'),
  newer(3,{'meta/discard':memo('버전 변경')}),
  newer(3,{'meta/fresh':memo('최근 버전')},'meta/fresh'),
  newer(3,{'meta/last':memo('마지막')})
 ]
 const calls:[string|null,Patch][]=[]
 const input={'meta/mine':memo('내 변경')}
 const result=await receiveChanges(1,input,async(key,patch)=>{
  calls.push([key,patch])
  return responses.shift()!
 })
 expect(calls).toEqual([[null,input],['meta/old',{}],[null,{}],['meta/fresh',{}]])
 expect(result.revision).toBe(3)
 expect(Object.keys(result.documents)).toEqual(['meta/fresh','meta/last'])
})

it('D06 — a missing continuation, repeated key or a broken connection never yields a partial account',async()=>{
 const first=newer(4,{'meta/a':memo('비공개')},'meta/a')
 for(const next of [first,{...first,accepted:true,next_key:null},newer(4,{},'meta/absent'),newer(4,{}),newer(0,{})]){
  await expect(receiveChanges(1,{},async key=>key?next:first)).rejects.toThrow()
 }
 await expect(receiveChanges(1,{},async key=>{
  if(key)throw Error('offline')
  return first
 })).rejects.toThrow('offline')
 let calls=0
 await expect(receiveChanges(0,{},async()=>newer(++calls,first.documents,'meta/a'))).rejects.toThrow('다른 기기')
 expect(calls).toBe(6)
})
