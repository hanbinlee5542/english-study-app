import {readFileSync} from 'node:fs'
import {expect,test,type Page} from '@playwright/test'
import {initialProfile,type Task,type Question} from '../src/domain/model'
import {begin} from '../src/domain/start'
import {button,guest,restoreGuest} from './studySetup'

const entries=readFileSync('content/validation/0-pre-a1-1.txt','utf8').split(/\r?\n/).filter(s=>/^base-[^|]+\|[^|]+\|/.test(s)).map(row=>row.split('|'))
const pending=new Set(['base-sun','base-music','base-book'])
async function prepare(page:Page,full=false){
 const profile=initialProfile()
 const items=entries.filter(([id])=>full||!pending.has(id))
 expect(items.length).toBe(full?264:261)
 const tasks:Task[]=['meaning','dictate','speak','spelling']
 const queue=items.map(([item,sense],n):Question=>({
   id:'question-'+n,item,sense,type:tasks[Math.floor(n/66)],gap:0,retry:0,words:[],choices:[]
 }))
 const historic=begin('기존 학습',queue)
 profile.sessions[historic.id]={...historic,finished:Date.now(),cursor:queue.length-1}
 queue.forEach(({id:qid,item,type,sense},i)=>{
  const id='attempt-'+i
  const wrong=full&&i>=132&&i<136
  profile.attempts[id]={id,qid,item,sense,type,session:historic.id,retry:0,duration:2,
   hint:false,assessment:false,result:wrong?'wrong':'correct',rating:wrong?1:3,answer:'practice',time:100+i,updated:100+i}
 })
 await restoreGuest(page,profile,historic.id)
 await page.goto('/?fixture=1#learn')
 await expect(page.locator('.promotion')).toBeVisible()
}
async function answer(page:Page,wrong=false){
 const profile=await guest(page)
 const s=Object.values(profile.sessions).find(s=>!s.finished)!
 const q=s.queue[s.cursor]
 expect(q.type).toBe('spelling')
 expect(pending.has(q.item)).toBe(true)
 await page.getByLabel('내 답').fill(wrong?'banana':q.item.slice(5))
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveClass(wrong?/incorrect/:/correct/)
}

test('FB-004 mobile flow resumes only the three outstanding senses and advances just words',async({page})=>{
 await page.setViewportSize({width:320,height:670})
 await prepare(page)
 const panel=page.locator('.promotion')
 await expect(panel).toContainText('단어 · Pre-A1')
 await expect(panel).toContainText('261 / 264개 풀이 완료')
 await expect(panel).toContainText('98.9%')
 await panel.locator('.promotion-main > summary').click()
 await expect(panel.locator('.promotion-area')).toHaveCount(4)
 for(const control of ['.promotion-main > summary','.promotion-info > summary']){
  const toggle=panel.locator(control)
  await expect(toggle).toBeVisible()
  expect(await toggle.evaluate(el=>Math.min(el.getBoundingClientRect().width,el.getBoundingClientRect().height))).toBeGreaterThanOrEqual(44)
 }
 const criteria=panel.locator('.promotion-info > summary')
 await criteria.click()
 await expect(panel.locator('.promotion-info p').first()).toBeVisible()
 await criteria.click()
 await panel.scrollIntoViewIfNeeded()
 expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
 await page.screenshot({path:'.local/feedback/main/progress-'+test.info().project.name+'.png',animations:'disabled',scale:'css'})
 await button(page,'남은 3개만 풀기').click()
 await expect(page.locator('.study-nav strong')).toHaveText(/1 \/ 3/)
 await expect.poll(async()=>Object.keys((await guest(page)).sessions).length).toBe(2)
 await answer(page,true)
 await button(page,'다음').click()
 await expect(page.locator('.study-nav strong')).toHaveText(/2 \/ 3/)
 await button(page,'학습 나가기').click()
 await button(page,'저장하고 나가기').click()
 await page.getByRole('link',{name:'학습',exact:true}).click()
 await page.reload()
 await button(page,'남은 2개만 풀기').click()
 await expect(page.locator('.study-nav strong')).toHaveText(/2 \/ 3/)
 await answer(page)
 await button(page,'다음').click()
 await expect(page.locator('.study-nav strong')).toHaveText(/3 \/ 3/)
 await expect.poll(async()=>Object.values((await guest(page)).attempts).length).toBe(263)
 await answer(page)
 await button(page,'다음').click()
 await expect(page.locator('.results')).toContainText('단어 · A1 승급!')
 await expect.poll(async()=>Object.values((await guest(page)).attempts).length).toBe(264)
 const p=await guest(page)
 expect(Object.values(p.sessions)).toHaveLength(2)
 expect(Object.values(p.attempts).filter(a=>a.retry)).toHaveLength(0)
 expect(p.prefs.assessed).toBeNull()
 await button(page,'다음 학습').click()
 await expect(panel).toContainText('단어 · A1')
 await expect(page.getByLabel('어휘 수준').locator('option:checked')).toContainText('A1 기준')
 await page.getByRole('button',{name:/^Lv. 2 /}).click()
 await expect(panel).toContainText('짧은 표현 · Pre-A1')
 await page.getByRole('button',{name:/^Lv. 1 /}).click()
 await page.reload()
 await expect(panel).toContainText('단어 · A1')
})

test('FB-004 mobile flow targets speaking when coverage is complete but four speaking answers were missed',async({page})=>{
 await prepare(page,true)
 const panel=page.locator('.promotion')
 await expect(panel).toContainText('264 / 264개 풀이 완료')
 await expect(panel).toContainText('93.9%')
 await expect(panel).toContainText('말하기 영역을 더 연습')
 await button(page,'부족한 영역 보충하기').click()
 await expect(page.locator('.badges')).toContainText('영어로 말하기')
 await expect.poll(async()=>Object.values((await guest(page)).sessions).find(s=>!s.finished)?.queue.map(q=>q.type)).toEqual(Array(4).fill('speak'))
})
