import {test,expect} from '@playwright/test'
import {initialProfile,emptyMeta} from '../src/domain/model'
import {begin,setSession} from '../src/domain/session'
import {question} from '../src/domain/plan'

test('C03, D06 — answering with 10,000 personal entries keeps the draft responsive and durable',async({page})=>{
 test.setTimeout(90000)
 const p=initialProfile()
 for(let i=0;i<10000;i++){
   const id='user-entry-'+i
   p.meta[id]={...emptyMeta(),saved:true,memo:'내 단어장 · '+i,custom:{id,en:'entry '+i,ko:'사용자 단어 '+i,topic:'내 자료',level:2,grade:1}}
 }
 const item=p.meta['user-entry-42'].custom!
 const set=begin('개인 자료',[question(item,'spelling',[item])])
 const data=Buffer.from(JSON.stringify(setSession(p,set)))
 await page.addInitScript(()=>{
   const metrics={durations:[] as number[],large:0}
   Object.assign(window,{storageMetrics:metrics})
   const put=IDBObjectStore.prototype.put
   IDBObjectStore.prototype.put=function(...args){
     if(this.name!=='profiles')return put.apply(this,args)
     const start=performance.now()
     const result=put.apply(this,args)
     metrics.durations.push(Math.round((performance.now()-start)*10)/10)
     if(args[0]?.kind==='meta'||args[0]?.kind==='questions'||args[0]?.meta&&Object.hasOwn(args[0].meta,'user-entry-9999'))metrics.large++
     return result
   }
 })
 await page.goto('/#settings')
 await page.locator('input[type=file]').setInputFiles({name:'large.json',mimeType:'application/json',buffer:data})
 await page.getByRole('button',{name:'복원하기',exact:true}).click()
 await page.getByRole('button',{name:'이어서 학습하기',exact:true}).click()
 const answer=page.getByLabel('내 답')
 await expect(answer).toBeVisible()
 await page.evaluate(()=>{
   const {storageMetrics:m}=window as unknown as {storageMetrics:{large:number,durations:number[]}}
   m.durations.length=0;m.large=0
 })
 const start=Date.now()
 await answer.pressSequentially('sample typed answer',{delay:30})
 const typing=Date.now()-start
 await expect(answer).toHaveValue('sample typed answer')
 await page.waitForTimeout(250)
 const metrics=await page.evaluate(()=>(window as unknown as {storageMetrics:{large:number,durations:number[]}}).storageMetrics)
 console.log('Scale test',Math.round(data.length/1024)+' KiB',typing+' ms including key delays',JSON.stringify(metrics))
 expect(metrics.large).toBe(0)
 expect(metrics.durations.length).toBeGreaterThan(0)
 await page.reload()
 await expect(answer).toHaveValue('sample typed answer')
 await answer.fill('entry 42')
 await answer.press('Enter')
 await expect(page.locator('.result-label')).toContainText('정답')
 await page.reload()
 await expect(page.locator('.result-label')).toContainText('정답')
})
