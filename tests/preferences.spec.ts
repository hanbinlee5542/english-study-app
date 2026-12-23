import {test,expect,type Page} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {initialProfile,emptyMeta} from '../src/domain/model'
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
test('goals, dark mode, validated backup restoration and cross-page storage',async({page})=>{
 await page.goto('/')
 await page.getByLabel('목표 시간 변경').click()
 await button(page,'60분').click()
 await button(page,'저장하기').click()
 await expect(page.getByText('목표 60분')).toBeVisible()
 await button(page,'설정').click()
 await button(page,'다크').click()
 await page.getByLabel('표시 이름').fill('단어 연습')
 await button(page,'이름 저장').click()
 await page.reload()
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
 const f=page.waitForEvent('download')
 await page.getByRole('button',{name:/전체 기록 백업/}).click()
 const file=await readFile(await (await f).path())
 const data=JSON.parse(file.toString())
 expect(data.prefs.name).toBe('단어 연습')
 expect(data.prefs.goal).toBe(60)
 await page.locator('input[type=file]').setInputFiles({name:'wrong.json',mimeType:'application/json',buffer:Buffer.from('{}')})
 await expect(page.getByRole('alert')).toBeVisible()
 await expect(page.getByLabel('표시 이름')).toHaveValue('단어 연습')
 await button(page,'기기 기록 초기화').click()
 await button(page,'초기화').click()
 await expect(page.locator('html')).toHaveAttribute('data-theme','light')
 await expect(page.getByText('목표 30분')).toBeVisible()
 await button(page,'설정').click()
 await page.locator('input[type=file]').setInputFiles({name:'good.json',mimeType:'application/json',buffer:file})
 await button(page,'복원하기').click()
 await expect(page.getByText('목표 60분')).toBeVisible()
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
 await page.screenshot({path:'.local/dark.png'})
})
test('L03, L04 — independent grade and topic restrictions',async({page})=>{
 await page.goto('/#learn')
 await button(page,'세부 설정').click()
 await page.getByLabel('어휘 수준').selectOption('5')
 await button(page,'기술').click()
 await expect(page.locator('.preview')).toContainText('Lv. 1')
 await page.reload()
 await expect(page.getByRole('button',{name:'기술'})).toHaveAttribute('aria-pressed','true')
 await page.getByLabel('주제 직접 입력').fill('no matches expected')
 await expect(page.locator('.launchbar button')).toBeDisabled()
 await page.getByLabel('주제 직접 입력').fill('ambiguous')
 await button(page,'1문제 시작하기').click()
 await expect(page.getByText('ambiguous',{exact:true})).toBeVisible()
})
test('V06 — permission denied and speech unavailable remain ungraded',async({page})=>{
 await page.addInitScript(()=>{
  class FakeRecognition{
   onerror?:(event:{error:string})=>void
   onend?:()=>void
   start(){this.onerror?.({error:'not-allowed'});this.onend?.()}
   abort(){}
  }
  Object.defineProperty(window,'SpeechRecognition',{value:FakeRecognition})
 })
 await page.goto('/')
 await button(page,'말하기').click()
 await button(page,'말하기 시작').click()
 await expect(page.getByText(/음성이 인식 서비스/)).toBeVisible()
 await button(page,'동의하고 말하기').click()
 await expect(page.getByText(/마이크 접근이 꺼져/)).toBeVisible()
 await button(page,'입력 문제로 바꾸기').click()
 await expect(page.getByText('대체 문제')).toBeVisible()
 await button(page,'학습 나가기').click()
 await button(page,'저장하고 나가기').click()
 await expect(page.getByText('0문제',{exact:true})).toBeVisible()
})
test('A08 — navigation, zoom and narrow screens',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 await page.goto('/')
 for(const pageName of ['홈','학습','복습','단어장','통계','설정']){
  if(pageName==='설정')await button(page,'설정').click()
  else await page.getByRole('link',{name:pageName,exact:true}).click()
  await expect(page.locator('h1')).toContainText(pageName==='홈'?'오늘의 학습':pageName)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth),pageName).toBe(320)
 }
 await page.setViewportSize({width:640,height:720})
 await page.evaluate(()=>document.documentElement.style.fontSize='200%')
 for(const name of ['홈','학습','복습','단어장','통계']){
  await page.getByRole('link',{name,exact:true}).click()
  await expect(page.locator('h1')).toContainText(name==='홈'?'오늘의 학습':name)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth),name).toBe(640)
 }
})
test('D04–05 canceled or failed backup never replaces local data and a guest can choose to combine',async({page})=>{
 await page.addInitScript(()=>{
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(...args){
    if(this.name==='sync'&&sessionStorage.getItem('quota'))throw new DOMException('quota','QuotaExceededError')
    return put.apply(this,args)
  }
 })
 await page.goto('/')
 await button(page,'단어장에 저장').click()
 await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
 await button(page,'설정').click()
 const data=initialProfile()
 data.prefs.name='통합 성공'
 data.prefs.goal=45
 data.meta['base-coffee']={...emptyMeta(),saved:true,memo:'함께 외우기'}
 const load=()=>page.locator('input[type=file]').setInputFiles({name:'combine.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 data.seconds['2026-02-30-X']=45
 await load()
 await expect(page.getByRole('alert')).toContainText('현재 기록은 유지했어요')
 data.seconds={}
 await load()
 await page.evaluate(()=>sessionStorage.setItem('quota','1'))
 await button(page,'복원하기').click()
 await expect(page.getByRole('alert')).toContainText('기존 기록은 유지했어요')
 await page.evaluate(()=>sessionStorage.removeItem('quota'))
 await page.reload()
 await expect(page.getByLabel('표시 이름')).toHaveValue('')
 await load()
 await page.getByRole('switch',{name:'현재 학습 기록과 합치기'}).check()
 await page.getByRole('switch',{name:/백업의 설정도 가져오기/}).check()
 await button(page,'합치기').click()
 await expect(page.getByText('목표 45분')).toBeVisible()
 await page.getByRole('link',{name:'단어장'}).click()
 await page.reload()
 await expect(page.locator('.entry-main')).toHaveCount(2)
})
