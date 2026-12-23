import {test,expect,type Page} from '@playwright/test'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})

async function player(page:Page,withKorean:boolean){
 await page.addInitScript(({ko})=>{
   class Utterance{constructor(public text:string){}}
   Object.defineProperty(window,'SpeechSynthesisUtterance',{value:Utterance})
   const voices=[{lang:'en-US',localService:true,voiceURI:'a'}]
   if(ko)voices.push({lang:'ko-KR',localService:true,voiceURI:'b'})
   let current:SpeechSynthesisUtterance|undefined
   const log:string[]=[]
   Object.defineProperty(window,'speechSynthesis',{value:{
     getVoices:()=>voices,
     log,
     speak(u:SpeechSynthesisUtterance){current=u;log.push(u.lang);u.onstart?.({} as SpeechSynthesisEvent)},
     complete(){current?.onend?.({} as SpeechSynthesisEvent)},
     cancel(){current=undefined},
     addEventListener(){},removeEventListener(){}
   }})
 },{ko:withKorean})
 await page.goto('/#words')
 await button(page,'전체 자료').click()
 await page.getByLabel('단어장 검색').fill('coffee')
 await button(page,'연속 듣기').click()
 await expect(page.locator('.flash')).toBeVisible()
 await expect(page.locator('.exercise')).toHaveCSS('display','flex')
}
async function complete(page:Page){await page.evaluate(()=>(window.speechSynthesis as unknown as {complete:()=>void}).complete())}
async function sounds(page:Page){return page.evaluate(()=>(window.speechSynthesis as unknown as {log:string[]}).log)}
test('V02, V04 — bilingual order, pause and resume the current expression after reload',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 await player(page,true)
 await page.getByRole('switch').check()
 await button(page,'재생').click()
 await expect(page.locator('.flash mark')).not.toBeEmpty()
 await complete(page)
 await expect(page.locator('.flash p')).toHaveClass('accent')
 await complete(page)
 await expect.poll(()=>sounds(page)).toEqual(['en-US','ko-KR','en-US'])
 await complete(page)
 await expect(page.locator('.study-nav small')).toContainText('2 /')
 await button(page,'일시 정지').click()
 const item=await page.locator('.flash strong').innerText()
 await page.reload()
 await expect(page.locator('.study-nav small')).toContainText('2 /')
 await expect(page.locator('.flash strong')).toHaveText(item)
 await expect(button(page,'재생')).toBeVisible()
 expect(await sounds(page)).toEqual([])
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
 await button(page,'단어장으로').click()
 await button(page,'전체 자료').click()
 await page.getByLabel('단어장 검색').fill('coffee')
 await button(page,'연속 듣기').click()
 await expect(page.locator('.study-nav small')).toContainText('2 /')
 await expect(page.locator('.flash strong')).toHaveText(item)
 await button(page,'단어장으로').click()
 await button(page,'전체 자료').click()
 await page.getByLabel('단어장 검색').fill('apple')
 await button(page,'연속 듣기').click()
 await expect(page.locator('.study-nav small')).toContainText('1 /')
})
test('V04 — show the translation when no Korean voice is installed and pause during the gap',async({page})=>{
 await player(page,false)
 await page.getByRole('switch').check()
 await button(page,'재생').click()
 await complete(page)
 await expect(page.locator('.flash p')).toHaveClass('accent')
 await button(page,'일시 정지').click()
 await expect(page.locator('.flash p')).not.toHaveClass('accent')
 await button(page,'다음 표현').click()
 await expect(page.locator('.study-nav small')).toContainText('2 /')
 expect(await sounds(page)).toEqual(['en-US'])
})
