import {test,expect,type Page} from '@playwright/test'
import {initialProfile} from '../src/domain/model'
import {begin} from '../src/domain/start'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})

async function reports(page:Page){
 const p=initialProfile()
 p.prefs.playQuestion=false
 p.prefs.playAnswer=false
 p.seconds={'2024-12-22-phone':120,'2024-12-27-phone':105,'2024-12-31-phone':390,'2025-01-02-desktop':360,'2025-01-03-phone':15}
 const miss=(date:string,id:string,item:string,sense?:string)=>{
  const q={id:'q-'+id,item,sense,type:'meaning' as const,retry:0,gap:0,choices:[],words:[]}
  const session=begin('기초',[q])
  const time=Date.parse(date+'T09:30:00+09:00')
  p.sessions[session.id]={...session,started:time-2500,updated:time,finished:time}
  p.attempts[id]={id,item,session:session.id,qid:q.id,sense,type:q.type,time,updated:time,duration:2.5,assessment:false,retry:0,result:'wrong',answer:'정류장',rating:1,hint:false}
 }
 miss('2024-12-22','a','base-bank','은행')
 miss('2024-12-27','b','base-bank','강둑')
 miss('2024-12-31','c','base-bank','강둑')
 miss('2025-01-02','d','base-bank','강둑')
 miss('2025-01-03','e','base-i-like-coffee')
 await page.clock.setFixedTime(new Date('2025-01-03T13:30:00+09:00'))
 await page.goto('/#settings')
 await page.locator('input[type=file]').setInputFiles({name:'stats.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))})
 await button(page,'복원하기').click()
 await page.getByRole('link',{name:'통계',exact:true}).click()
 await expect(page.locator('.period-focus')).toContainText('강둑')
}

test('T02, T03 — compare first attempts, drill into a date and start the missed sense inside the selected period',async({page})=>{
 await page.setViewportSize({width:320,height:750})
 await reports(page)
 await expect(page.locator('.metrics')).toContainText('12분')
 const weak=page.locator('.period-focus')
 await expect(weak.locator('.report-item')).toHaveCount(2)
 await expect(weak.locator('.report-item').first()).toContainText('2회 오답')
 await weak.locator('.report-item').first().click()
 await expect(page.getByRole('dialog').getByText('강둑',{exact:true})).toBeVisible()
 await button(page,'닫기').click()
 await page.locator('.compare-periods summary').click()
 const table=page.getByRole('table',{name:'학습 기록 비교'})
 await expect(table.getByRole('row',{name:/푼 문제/})).toContainText('1개3개')
 await expect(table.getByRole('row',{name:/최초 정답률/})).toContainText('0%0%')
 await expect(page.getByText('학습 기록을 복원했어요.',{exact:true})).toHaveCount(0)
 await page.screenshot({path:'.local/period320.png',fullPage:true,animations:'disabled',scale:'css'})
 await button(page,'이전 달').click()
 await expect(page.locator('.month-grid [aria-pressed=true]')).toHaveText('31')
 await expect(page.locator('.day-summary')).toContainText('12월 31일')
 await expect(page.locator('.day-summary')).toContainText('6분 · 1문제')
 await page.locator('.daily-record summary').click()
 const entry=page.locator('.daily-record .report-item')
 await expect(entry).toContainText('강둑')
 await expect(entry).toContainText('오답')
 await entry.click()
 await expect(page.getByRole('dialog').getByText('강둑',{exact:true})).toBeVisible()
 await button(page,'닫기').click()
 await button(page,'달력에서 오늘로 이동').click()
 await expect(page.locator('.month-grid [aria-pressed=true]')).toHaveText('3')
 await expect(page.locator('.daily-record')).not.toHaveAttribute('open','')
 await button(page,'월간').click()
 await expect(weak.locator('.report-item').filter({hasText:'강둑'})).toContainText('1회 오답')
 await weak.getByRole('button',{name:'현재 시제 문법 사전 열기'}).click()
 await button(page,'통계로 돌아가기').click()
 await button(page,'전체').click()
 await expect(page.locator('.compare-periods')).toHaveCount(0)
 await expect(weak.locator('.report-item')).toHaveCount(3)
 await expect(weak.locator('.report-item').first()).toContainText('3회 오답')
 await button(page,'주간').click()
 await button(page,'오답 2문제 복습하기').click()
 await expect(page.locator('.context-clue')).toContainText('강가에서')
})

test('T03, A08 — calendar and comparisons stay within 320px when text is enlarged',async({page})=>{
 await page.setViewportSize({width:320,height:730})
 await reports(page)
 await page.evaluate(()=>{document.documentElement.style.fontSize='200%'})
 await page.locator('.compare-periods summary').click()
 await button(page,'이전 달').click()
 await page.locator('.daily-record summary').click()
 const wide=await page.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>('main *')).filter(el=>el.clientWidth&&el.scrollWidth-el.clientWidth>2&&getComputedStyle(el).overflowX==='visible').map(el=>[el.className,el.scrollWidth-el.clientWidth]).slice(0,8))
 expect(wide).toEqual([])
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(321)
})

test('T03, R06 — the frequency on each row follows date and sense filters in the notebook',async({page})=>{
 await reports(page)
 await page.locator('.period-focus').getByRole('button',{name:'오답노트'}).click()
 const row=page.locator('.entry-main').filter({hasText:'bank'})
 await expect(row).toContainText('오답 4회')
 await page.getByLabel('오답 검색',{exact:true}).fill('강둑')
 await expect(row).toContainText('오답 3회')
 await button(page,'필터').click()
 await page.locator('.filter-panel input[type=date]').fill('2025-01-02')
 await expect(row).toContainText('오답 1회')
 await expect(row).toContainText('강둑')
 await button(page,'졸업 기록').click()
 await expect(page).toHaveURL(/#review\/graduated$/)
 await expect(page.getByText('아직 졸업한 표현이 없어요')).toBeVisible()
 await button(page,'취약 영역').click()
 await expect(page.getByLabel('오답 검색',{exact:true})).toHaveValue('')
 await page.goBack()
 await expect(button(page,'졸업 기록')).toHaveAttribute('aria-pressed','true')
 await page.goBack()
 await expect(button(page,'오답노트')).toHaveAttribute('aria-pressed','true')
 await expect(page.getByLabel('오답 검색',{exact:true})).toHaveValue('강둑')
 await expect(page.locator('.filter-panel input[type=date]')).toHaveValue('2025-01-02')
 await expect(row).toContainText('오답 1회')
 await page.getByText('내 오답 보기',{exact:true}).click()
 await expect(page.locator('.error-record')).toHaveCount(1)
 await expect(page.locator('.error-record')).toContainText('2025-01-02')
})

test('R06, A08 — review keeps its current list and all five counts at small and enlarged widths',async({page})=>{
 await page.setViewportSize({width:320,height:680})
 await page.goto('/#review')
 const cards=page.getByRole('region',{name:'복습 목록'}).getByRole('button')
 await expect(cards).toHaveCount(5)
 for(const name of ['오늘 복습','오답노트','취약 영역','복습 예정','졸업 기록']){
  await expect(button(page,name)).toHaveAccessibleDescription('0개')
 }
 await button(page,'복습 예정').click()
 await expect(page).toHaveURL(/#review\/upcoming$/)
 await page.reload()
 await expect(button(page,'복습 예정')).toHaveAttribute('aria-pressed','true')
 await expect(page.getByText('예정된 복습이 없어요')).toBeVisible()
 for(const width of [320,390,768,1024,1340]){
  await page.setViewportSize({width,height:760})
  for(const size of [100,200]){
   await page.evaluate(n=>{document.documentElement.style.fontSize=n+'%'},size)
   const wide=await cards.evaluateAll(nodes=>nodes.filter(el=>el.clientWidth===0||el.scrollWidth>el.clientWidth+1).map(el=>el.textContent))
   expect(wide,width+'px, '+size+'%').toEqual([])
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1)
  }
 }
})
