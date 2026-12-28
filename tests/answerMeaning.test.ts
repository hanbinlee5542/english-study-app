import {afterEach,expect,it,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import worker from '../scripts/beta-worker'
import {baseItems,loadLessons,loadLexicon} from '../src/content/bank'
import {decodeLessons,decodeTextPack} from '../src/content/lessons'
import {wrongSpelling,localMeanings,externalMeaning} from '../src/domain/answerMeaning'
import {dictionaryTerm} from '../src/beta/dictionary'
import type {AccessRuntime} from '../src/beta/runtime'

loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
afterEach(()=>vi.unstubAllGlobals())

it('FB-002 permits only submitted wrong spelling answers after grading',()=>{
 const wrong={type:'spelling',answer:'apple',result:'wrong',assessment:false} as const
 expect(wrongSpelling(wrong)).toBe(true)
 expect(wrongSpelling({...wrong,answer:'  '})).toBe(false)
 expect(wrongSpelling({...wrong,assessment:true})).toBe(false)
 expect(wrongSpelling({...wrong,type:'write'})).toBe(false)
 for(const result of ['correct','self','revealed'] as const)expect(wrongSpelling({...wrong,result})).toBe(false)
})

it('FB-002 matches whole forms, competing meanings and phrase variants in the local dictionary',()=>{
 const find=(text:string)=>localMeanings(baseItems,text)
 expect(find('LEND')).toEqual([{base:'',meanings:['빌려주다']}])
 expect(find('dessert')).toEqual([{base:'',meanings:['후식']}])
 expect(find('sir')).toEqual([{base:'',meanings:['선생님(성인 남성을 정중하게 부를 때)']}])
 expect(find('teacher')).toEqual([{base:'',meanings:['선생님(교사)']}])
 expect(find('lent')).toEqual([{base:'lend',meanings:['빌려주다']}])
 expect(find('went')).toEqual([{base:'go',meanings:['가다','상태가 변하다','서로 어울리다','진행되다','제자리가 ~이다','~라는 소리가 나다']}])
 expect(find('hot')[0].meanings).toEqual(expect.arrayContaining(['뜨거운','더운']))
 expect(find('picked   up')).toEqual([{base:'pick up',meanings:['찾으러 가다','데리러 가다','줍다']}])
 expect(find('picked up the bicycle')).toEqual([])
 expect(find('dbadgexyz')).toEqual([])
})

it('FB-002 disables remote calls in an offline, disabled or undeclared session',async()=>{
 const lookup=vi.fn(async()=>({kind:'missing'}))
 const access={status:()=>({connected:true,dictionary:true}),lookup} as unknown as AccessRuntime
 const signal=new AbortController().signal
 vi.stubGlobal('navigator',{onLine:false})
 expect(await externalMeaning('xxyz',true,access,signal)).toEqual({kind:'offline'})
 vi.stubGlobal('navigator',{onLine:true})
 expect(await externalMeaning('xxyz',false,access,signal)).toEqual({kind:'unavailable'})
 expect(await externalMeaning('xxyz',true,undefined,signal)).toEqual({kind:'unavailable'})
 for(const s of ['size: blue','hi\nplease','A@B.com','a1','한글',' ', 'my name is Sam','New Name','one two three four five','a'.repeat(41)]){
  expect(dictionaryTerm(s)).toBe(false)
  expect(await externalMeaning(s,true,access,signal)).toEqual({kind:'restricted'})
 }
 expect(lookup).not.toHaveBeenCalled()
 expect(await externalMeaning(' give up ',true,access,signal)).toEqual({kind:'missing'})
 expect(lookup).toHaveBeenCalledWith('give up',signal)
 lookup.mockRejectedValueOnce(new TypeError('offline'))
 expect(await externalMeaning('give up',true,access,signal)).toEqual({kind:'error'})
})

const release={id:'7'.repeat(64),scope:'all' as const,app:'v1.1.0',content:'2026.12',commit:'8'.repeat(40)}
const origin='https://beta.example.invalid'
const auth={allowed:true,user:crypto.randomUUID(),session:crypto.randomUUID(),channel:'beta',now:1,release,admin:false}
const env={
 ORIGIN:origin,API:'https://api.example.invalid',PUBLISHABLE:'public',CHANNEL:'beta' as const,
 ASSETS:{fetch:vi.fn()},RELEASES:[release],
 AZURE_TRANSLATOR_TIER:'F0',AZURE_TRANSLATOR_KEY:'fake-key',AZURE_TRANSLATOR_REGION:'eastasia'
}
const headers={Authorization:'Bearer session',Origin:origin,'Content-Type':'application/json','X-Dayling-Release':release.id}
const post=(payload:unknown={text:'give up'},extra:Record<string,string>={},server=env)=>
 worker.fetch(new Request(origin+'/api/dictionary',{method:'POST',headers:{...headers,...extra},body:JSON.stringify(payload)}),server)

it('FB-002 requires an invited release, same origin, valid term and configured F0 before lookup',async()=>{
 const api=vi.fn(async()=>Response.json(auth))
 vi.stubGlobal('fetch',api)
 expect((await post(undefined,{Authorization:''})).status).toBe(401)
 expect((await post(undefined,{Origin:'https://elsewhere.invalid'})).status).toBe(403)
 expect((await post(undefined,{'Content-Type':'text/plain'})).status).toBe(415)
 expect((await worker.fetch(new Request(origin+'/api/dictionary'),env)).status).toBe(405)
 expect(api).not.toHaveBeenCalled()
 api.mockResolvedValueOnce(Response.json({allowed:false}))
 expect((await post()).status).toBe(403)
 expect((await post(undefined,{'X-Dayling-Release':'3'.repeat(64)})).status).toBe(403)
 for(const invalid of [{text:'a@b.c'},{text:'valid',account:'account'}, {text:'a'.repeat(3000)},[]]){
  expect((await post(invalid)).status).toBe(400)
 }
 for(const server of [{...env,AZURE_TRANSLATOR_KEY:''},{...env,AZURE_TRANSLATOR_TIER:'S1'}]){
  const access=await worker.fetch(new Request(origin+'/api/access',{headers}),server)
  expect(await access.json()).toEqual(auth)
  expect(await (await post(undefined,{},server)).json()).toEqual({kind:'unavailable'})
 }
 expect(api).toHaveBeenCalledTimes(10)
})

it('FB-002 keeps pre-disclosure releases local during staging and rollback',async()=>{
 const previous={...release,app:'v1.0.0',id:'6'.repeat(64)}
 const server={...env,RELEASES:[release,previous]}
 const permission={...auth,release:previous}
 const calls=vi.fn(async()=>Response.json(permission))
 vi.stubGlobal('fetch',calls)
 const access=await worker.fetch(new Request(origin+'/api/access',{headers}),server)
 expect(await access.json()).toEqual(permission)
 expect((await post(undefined,{},server)).status).toBe(403)
 expect(await (await post(undefined,{'X-Dayling-Release':previous.id},server)).json()).toEqual({kind:'unavailable'})
 expect(calls).toHaveBeenCalledTimes(3)
})

it('FB-002 forwards only one term and returns bounded Korean text without persisting it',async()=>{
 const calls=vi.fn(async(url:string,init:RequestInit)=>{
  if(url.startsWith(env.API))return Response.json(auth)
  expect(url).toBe('https://api.cognitive.microsofttranslator.com/dictionary/lookup?api-version=3.0&from=en&to=ko')
  expect(init.method).toBe('POST')
  expect(init.redirect).toBe('manual')
  expect(init.headers).toEqual({'Ocp-Apim-Subscription-Key':'fake-key','Ocp-Apim-Subscription-Region':'eastasia','Content-Type':'application/json'})
  expect(JSON.parse(String(init.body))).toEqual([{Text:'give up'}])
  return Response.json([{translations:[{displayTarget:'포기하다',extra:'ignore'},{displayTarget:'포기하다'},{displayTarget:'단념하다'}]}])
 })
 vi.stubGlobal('fetch',calls)
 const access=await worker.fetch(new Request(origin+'/api/access',{headers}),env)
 expect((await access.json()).dictionary).toBe(true)
 const response=await post()
 expect(response.headers.get('cache-control')).toContain('no-store')
 expect(await response.json()).toEqual({kind:'found',meanings:['포기하다','단념하다']})
 expect(calls).toHaveBeenCalledTimes(3)
})

it('FB-002 distinguishes an empty dictionary from broken, rate-limited and exhausted replies',async()=>{
 const api=vi.fn(async()=>Response.json(auth))
 vi.stubGlobal('fetch',api)
 async function upstream(result:Response){
  api.mockResolvedValueOnce(Response.json(auth)).mockResolvedValueOnce(result)
  return post()
 }
 expect(await (await upstream(Response.json([{translations:[]}]))).json()).toEqual({kind:'missing'})
 expect((await upstream(Response.json([{}]))).status).toBe(503)
 expect((await upstream(Response.json({error:{code:403000}},{status:403}))).status).toBe(503)
 expect(await (await upstream(Response.json({},{status:429}))).json()).toEqual({kind:'limited'})
 expect(await (await upstream(Response.json({error:{code:403001}},{status:403}))).json()).toEqual({kind:'quota'})
 api.mockClear()
 expect(await (await post()).json()).toEqual({kind:'quota'})
 expect(api).toHaveBeenCalledTimes(1)
})
