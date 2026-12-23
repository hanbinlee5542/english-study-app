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
     systemPause(){current?.onpause?.({} as SpeechSynthesisEvent)},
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
test('V04 — resume after a system interruption without skipping the rest of the current expression',async({page})=>{
 await player(page,true)
 const row=await page.locator('.flash strong').innerText()
 await button(page,'재생').click()
 await page.evaluate(()=>(window.speechSynthesis as unknown as {systemPause:()=>void}).systemPause())
 await expect(page.getByText(/재생이 중단됐어요/)).toBeVisible()
 await expect(button(page,'재생')).toBeVisible()
 await expect(page.locator('.flash strong')).toHaveText(row)
 await button(page,'재생').click()
 await expect.poll(()=>sounds(page)).toEqual(['en-US','en-US'])
 await expect(page.getByText(/재생이 중단됐어요/)).toHaveCount(0)
 await expect(page.locator('.study-nav small')).toContainText('1 /')
})
test('V04 — a broken Korean voice falls back to text, then continues the English track',async({page})=>{
 await player(page,true)
 await page.getByRole('switch').check()
 await page.evaluate(()=>{
   const synth=window.speechSynthesis
   const speak=synth.speak.bind(synth)
   synth.speak=u=>{
    if(u.lang==='ko-KR')u.onerror?.({error:'voice-unavailable'} as SpeechSynthesisErrorEvent)
    else speak(u)
   }
 })
 await button(page,'재생').click()
 await complete(page)
 await expect(page.getByText(/한국어 음성을 재생할 수 없어/)).toBeVisible()
 await expect(page.locator('.flash p')).toHaveClass('accent')
 await expect.poll(()=>sounds(page)).toEqual(['en-US','en-US'])
 await complete(page)
 await expect(page.locator('.study-nav small')).toContainText('2 /')
 await expect(button(page,'일시 정지')).toBeVisible()
})
test('V01 — show the only voice, preview once and keep the preferred voice across offline use',async({page,context})=>{
 await page.setViewportSize({width:320,height:740})
 await page.addInitScript(()=>{
   const us=(name:string,localService:boolean)=>({name,voiceURI:name,lang:'en-US',localService})
   const voices=[us('Ava',true),{...us('London',true),lang:'en-GB'}]
   const log:string[]=[]
   const synth=Object.assign(new EventTarget(),{
    log,
    getVoices:()=>voices,
    addNetwork(){
     voices.push(us('Taylor',false))
     synth.dispatchEvent(new Event('voiceschanged'))
    },
    speak(u:SpeechSynthesisUtterance){
     log.push(u.voice!.name)
     u.onstart?.({} as SpeechSynthesisEvent)
     u.onend?.({} as SpeechSynthesisEvent)
    },
    cancel(){}
   })
   Object.defineProperty(window,'speechSynthesis',{value:synth})
   Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(public text:string){}}})
 })
 await page.goto('/#settings')
 const select=page.getByRole('combobox',{name:'미국식 영어 음성'})
 await expect(page.getByText('Ava · 기기 내장')).toBeVisible()
 await expect(select).toHaveCount(0)
 const audioSettings=page.locator('section').filter({hasText:'미국식 영어 음성'})
 await audioSettings.getByRole('button',{name:'3회',exact:true}).click()
 await button(page,'미리 듣기').click()
 await expect.poll(()=>sounds(page)).toEqual(['Ava'])
 await page.evaluate(()=>(window.speechSynthesis as unknown as {addNetwork:()=>void}).addNetwork())
 await expect(select.locator('option')).toHaveCount(3)
 await select.selectOption('Taylor')
 await expect(page.getByText(/온라인 음성은 재생할 텍스트/)).toBeVisible()
 await button(page,'미리 듣기').click()
 await expect.poll(()=>sounds(page)).toEqual(['Ava','Taylor'])
 await context.setOffline(true)
 try{
   await expect(page.getByText(/Ava 음성으로 재생해요/)).toBeVisible()
   await button(page,'미리 듣기').click()
   await expect.poll(()=>sounds(page)).toEqual(['Ava','Taylor','Ava'])
 }finally{await context.setOffline(false)}
 await expect(select).toHaveValue('Taylor')
 await expect(page.getByText(/Ava 음성으로 재생해요/)).toHaveCount(0)
 await button(page,'미리 듣기').click()
 await expect.poll(()=>sounds(page)).toEqual(['Ava','Taylor','Ava','Taylor'])
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
})
