import {expect,test,type Page} from '@playwright/test'
import {button,seed,word} from './studySetup'
import type {AccessRuntime} from '../src/beta/runtime'

type LookupTest={calls:string[],finish?:()=>void,aborted?:boolean}
const answer=async(page:Page,text:string)=>{
 await page.getByLabel('내 답').fill(text)
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toBeVisible()
}

test('P02 FB-002 only looks up an unknown wrong term and ignores stale replies',async({page})=>{
 await page.addInitScript(()=>{
  const state:LookupTest={calls:[]}
  Object.assign(window,{lookupTest:state})
  globalThis.daylingAccess={
   status:()=>({connected:true,dictionary:true}),
   lookup:(text:string,signal:AbortSignal)=>{
    state.calls.push(text)
    if(text==='quuxle')return new Promise(resolve=>{
     signal.addEventListener('abort',()=>{state.aborted=true})
     // A simulated slow transport resolves even if the UI cancels it.
     state.finish=()=>resolve({kind:'found',meanings:['이전 응답']})
    })
    return Promise.resolve({kind:'found',meanings:['두 번째 뜻']})
   }
  } as unknown as AccessRuntime
 })
 await seed(page,'spelling',word,'spelling')
 await expect(page.getByText(/Microsoft 사전으로 자동 전송/)).toBeVisible()
 await answer(page,'quuxle')
 const meaning=page.locator('.answered .answer-meaning')
 await expect(meaning).toContainText('뜻을 찾고 있어요')
 await button(page,'다음').click()
 await answer(page,'blorfex')
 await expect(meaning).toContainText('두 번째 뜻')
 await expect(meaning).toContainText('Microsoft Translator 자동 번역')
 const result=await page.evaluate(async()=>{
  const state=(window as unknown as {lookupTest:LookupTest}).lookupTest
  state.finish!()
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  return {calls:state.calls,aborted:state.aborted}
 })
 expect(result).toEqual({calls:['quuxle','blorfex'],aborted:true})
 await expect(meaning).toContainText('두 번째 뜻')
 await expect(meaning).not.toContainText('이전 응답')
 await expect(page.locator('.solution strong').first()).toHaveText('coffee')
})

test('P02 FB-002 explains offline dictionary entries and distinguishes missing configuration',async({page})=>{
 await seed(page,'spelling',word,'spelling')
 await expect(page.getByText(/Microsoft 사전으로 자동 전송/)).toHaveCount(0)
 await answer(page,'lent')
 const meaning=page.locator('.answered .answer-meaning')
 await expect(meaning).toHaveText('lend · 빌려주다')
 await button(page,'다음').click()
 await answer(page,'quuxle')
 await expect(meaning).toContainText('지금은 외부 사전을 사용할 수 없어요.')
 await expect(meaning).not.toContainText('철자를 확인해 보세요.')
})
