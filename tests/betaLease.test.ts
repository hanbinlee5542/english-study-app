import {it,expect} from 'vitest'
import {grant,offlineAccess,offlineLimit} from '../src/beta/lease'

const binding={user:'alice',session:'session-1',device:'phone-1',version:'intro-1'}
const start=Date.parse('2026-12-20T12:00:00Z')
const lease=grant(binding,start+400,start,start+1200)
it('D01–D04 / T08 never extends permission by opening, saving, downloading or retrying',()=>{
 expect(offlineLimit).toBe(604800000)
 expect(offlineAccess(null,binding,start,true,false)).toEqual({allowed:false,reason:'unverified'})
 expect(offlineAccess(lease,binding,start+2000,false,false)).toEqual({allowed:false,reason:'incomplete'})
 let saved=lease
 for(const elapsed of [3000,86400000,offlineLimit-60000,offlineLimit-1]){
  const result=offlineAccess(saved,binding,start+elapsed,true,false)
  if(!result.allowed)throw Error(result.reason)
  expect(result.until).toBe(lease.checked+offlineLimit)
  expect(result.remaining).toBe(offlineLimit-elapsed)
  saved=JSON.parse(JSON.stringify(result.lease))
 }
 expect(offlineAccess(saved,binding,start+offlineLimit,true,false)).toEqual({allowed:false,reason:'expired'})
 expect(offlineAccess(saved,binding,start+offlineLimit-5,true,false)).toEqual({allowed:false,reason:'clock'})
 expect(offlineAccess(lease,binding,start+1200,true,true)).toEqual({allowed:false,reason:'refused'})
 expect(()=>grant(binding,start,start,start-1)).toThrow()
 expect(()=>grant(binding,start,start,start+offlineLimit)).toThrow()
})
it('D05 / T08 binds cached material to one account, session, device and version',()=>{
 for(const key of ['user','session','device','version']){
  expect(offlineAccess(lease,{...binding,[key]:'changed'},start+2500,true,false)).toEqual({allowed:false,reason:'account'})
 }
 expect(offlineAccess({...lease,checked:NaN},binding,start+5000,true,false).allowed).toBe(false)
 expect(offlineAccess({...lease,seen:start-1},binding,start+5000,true,false).allowed).toBe(false)
})
