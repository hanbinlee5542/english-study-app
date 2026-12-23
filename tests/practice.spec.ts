import { test,expect,type Page } from '@playwright/test'
import {unpack} from '../src/storage/parts'
import { begin,setSession } from '../src/domain/session'
import { initialProfile,taskTypes,taskLabel,type Item,type Task,type Profile } from '../src/domain/model'
import { question } from '../src/domain/plan'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const word:Item={id:'base-coffee',en:'coffee',ko:'커피',level:1,topic:'음식',grade:1}
const sentence:Item={id:'base-i-like-coffee',en:'I like coffee.',ko:'저는 커피를 좋아해요.',level:3,topic:'일상',grade:1,picture:'coffee'}
const coffee:Item={...sentence,id:'base-the-coffee-is-hot',en:'The coffee is hot.',ko:'커피가 뜨거워요.'}
const getItem=(type:Task)=>type==='describe'?coffee:['spelling','meaning','choice'].includes(type)?word:sentence
const wrong='I do not like coffee.'
const voice='I like coffee.'

async function seed(page:Page,type:Task,item=getItem(type),lead?:Task){
 const bank=[item,...['사과','문','고양이','소년'].map((ko,i)=>({...item,ko,id:'d'+i,en:'word'+i}))]
 const q=question(item,type,bank)
 if(type==='blank')q.gap=1
 const s=begin('11종 채점',lead?[question(item,lead,bank),q]:[q])
 const profile=setSession(initialProfile(),s)
 await page.addInitScript(()=>{
  const w=window as unknown as {testSpeech:string,testSound:string[],testAborts:number}
  w.testSpeech=''
  w.testSound=[]
  w.testAborts=0
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {
   constructor(public text:string){}
  }})
  Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{localService:true,lang:'en-US',voiceURI:'en'}],
    speak:(u:{text:string,onend:()=>void})=>{w.testSound.push(u.text);setTimeout(()=>u.onend(),60)},
    cancel:()=>{},addEventListener:()=>{},removeEventListener:()=>{}
  }})
  Object.defineProperty(window,'SpeechRecognition',{value:class {
    onresult?:(event:unknown)=>void
    onend?:()=>void
    start(){if(w.testSpeech==='hold')return;setTimeout(()=>{this.onresult?.({results:[[{transcript:w.testSpeech}]]});this.onend?.()},80)}
    stop(){this.onend?.()}
    abort(){w.testAborts++}
  }})
 })
 await page.goto('/')
 await page.locator('.dashboard').waitFor()
 await page.evaluate(async(p)=>{
  const open=indexedDB.open('dayling')
  await new Promise<void>((resolve,reject)=>{
   open.onsuccess=()=>{
    const tx=open.result.transaction('profiles','readwrite')
    tx.objectStore('profiles').put(p,'guest')
    tx.oncomplete=()=>{open.result.close();resolve()}
    tx.onerror=()=>reject(tx.error)
   }
  })
 },profile)
 await page.goto('/?fixture=1#study/'+s.id)
 await expect(page.locator('.badges')).toContainText(taskLabel(lead??type))
 return s.id
}

async function guest(page:Page):Promise<Profile>{
 const parts=await page.evaluate(async()=>{
   const open=indexedDB.open('dayling')
   return new Promise<Parameters<typeof unpack>[1]>((resolve,reject)=>{
    open.onsuccess=()=>{
      const read=open.result.transaction('profiles').objectStore('profiles').getAll(IDBKeyRange.bound(['guest'],['guest',[]]))
      read.onsuccess=()=>{open.result.close();resolve(read.result)}
      read.onerror=()=>reject(read.error)
    }
   })
 })
 return unpack(null,parts)
}

async function answer(page:Page,type:Task,correct:boolean,item=getItem(type)){
 switch(type){
  case 'choice':
  case 'listen':{
    const right=page.locator('.choices button').filter({hasText:item.ko})
    const other=page.locator('.choices button').filter({hasNotText:item.ko})
    await expect(right).toHaveCount(1)
    await expect(other).toHaveCount(3)
    await (correct?right:other.first()).click()
    break
  }
  case 'order':{
    const words=correct?['I','like','coffee.']:['coffee.','like','I']
    for(const part of words)await button(page,part).click()
    break
  }
  case 'speak':
  case 'repeat':
   if(type==='speak')await expect(page.locator('.exercise')).not.toContainText(voice)
   await page.evaluate(value=>(window as unknown as {testSpeech:string}).testSpeech=value,correct?voice:wrong)
   await button(page,'말하기 시작').click()
   if(!correct)await button(page,'동의하고 말하기').click()
   await expect(page.locator('.speech p')).toHaveText(correct?voice:wrong)
   break
  default:{
   if(type==='dictate')await expect(page.locator('.exercise')).not.toContainText(voice)
   const target=type==='meaning'?word.ko:type==='blank'?'like':item.en
   await page.getByLabel('내 답').fill(correct?target:type==='spelling'?'cofee':type==='meaning'?'아이스커피를 뜻하나요':wrong)
  }
 }
 await button(page,'확인').click()
}
for(const type of taskTypes)test('A09 '+type+' first submission, correction and final recall',async({page})=>{
 const id=await seed(page,type)
 const deferred=['meaning','describe'].includes(type)
 await answer(page,type,false)
 await expect(page.locator('.result-label')).toHaveClass(new RegExp(deferred?'compare':'incorrect'))
 if(deferred){
   await expect(button(page,'다음')).toBeDisabled()
   await button(page,'다시 연습').click()
 }
 await button(page,'다음').click()
 await expect(page.locator('.badges')).toContainText('마무리 복습')
 await answer(page,type,true)
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await button(page,'다음').click()
 await expect(page.locator('.score')).toHaveText(deferred?'기록 없음':'0%')
 await expect(page.locator('.score-grid')).toContainText('재도전 성공1')
 const profile=await guest(page)
 const attempts=Object.values(profile.attempts).sort((a,b)=>a.time-b.time)
 expect(attempts.map(a=>[a.type,a.result,a.retry])).toEqual([[type,deferred?'self':'wrong',0],[type,'correct',2]])
 expect(profile.sessions[id].finished).toBeTruthy()
})
test('V05, V06 — abort microphone on pause and keep transferred hints out of independent accuracy',async({page})=>{
 const id=await seed(page,'speak')
 await page.evaluate(()=>(window as unknown as {testSpeech:string}).testSpeech='hold')
 await button(page,'힌트 보기').click()
 await expect(page.locator('.hint-box')).not.toContainText('발음 듣기')
 await button(page,'첫 글자').click()
 await button(page,'말하기 시작').click()
 await button(page,'동의하고 말하기').click()
 await expect(button(page,'말하기 중지')).toBeVisible()
 await page.keyboard.press('Escape')
 await expect(page.getByRole('dialog')).toBeVisible()
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {testAborts:number}).testAborts)).toBe(1)
 await button(page,'계속 학습하기').click()
 await expect(button(page,'말하기 시작')).toBeVisible()
 await expect(page.locator('.exercise')).not.toContainText(voice)
 await button(page,'입력 문제로 바꾸기').click()
 await page.getByLabel('내 답').fill('영어')
 await expect(page.getByText(/키보드의 한/)).toBeVisible()
 await page.getByLabel('내 답').fill(voice)
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('힌트와 함께 맞혔어요!')
 const p=await guest(page)
 expect(p.attempts[p.sessions[id].submitted!]).toMatchObject({type:'write',rating:2,hint:true})
 expect(Object.keys(p.attempts)).toHaveLength(1)
})
test('P07 — preserve the retry path when the browser reports an audio failure',async({page})=>{
 const id=await seed(page,'dictate')
 await page.evaluate(()=>{
   window.speechSynthesis.speak=u=>u.onerror?.({} as SpeechSynthesisErrorEvent)
 })
 await button(page,'느리게 듣기').click()
 await expect(page.getByText(/음성을 재생하지 못했어요/)).toBeVisible()
 await expect(page.locator('.exercise')).not.toContainText(voice)
 await button(page,'입력 문제로 바꾸기').click()
 await page.getByLabel('내 답').fill(voice)
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 const p=await guest(page)
 expect(Object.keys(p.attempts)).toHaveLength(1)
 expect(p.attempts[p.sessions[id].submitted!]).toMatchObject({type:'write',result:'correct'})
})
test('P11 — 320px illustration, alternate description, concepts and feedback after refresh',async({page})=>{
 await page.setViewportSize({width:320,height:675})
 await seed(page,'describe')
 const image=page.getByRole('img',{name:/따뜻한 커피/})
 await expect(image).toBeVisible()
 expect((await image.boundingBox())!.width).toBeGreaterThan(200)
 await expect(page.locator('.exercise')).not.toContainText('The coffee is hot.')
 await page.screenshot({path:'.local/picture320.png',fullPage:true})
 await page.getByLabel('내 답').fill("There's a cup of coffee.")
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await page.reload()
 await expect(image).toBeVisible()
 await expect(page.locator('.picture-feedback')).toContainText('내가 쓴 핵심어 · coffee')
 await expect(page.locator('.answered')).toContainText("There's a cup of coffee.")
 await expect(page.locator('.solution')).toContainText('커피가 뜨거워요.')
 await expect(button(page,'다음')).toBeInViewport()
 await expect(page.locator('.picture-feedback')).not.toContainText("There's a cup of coffee.")
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
 await page.screenshot({path:'.local/picture-result320.png',fullPage:true})
 const area=page.getByRole('region',{name:'채점 결과와 해설'})
 await area.evaluate(node=>{node.scrollTop=node.scrollHeight})
 await expect(button(page,'자세한 해설')).toBeInViewport()
 const viewport=await area.boundingBox()
 expect(viewport!.y+viewport!.height).toBeLessThan((await button(page,'다음').boundingBox())!.y)
 await page.screenshot({path:'.local/picture-more320.png',fullPage:true})
})
test('A03 — review listening only, graduate after two independent sets and reopen on a new error',async({page})=>{
 await seed(page,'listen',word,'choice')
 await answer(page,'choice',true,word)
 await button(page,'다음').click()
 await answer(page,'listen',false,word)
 await button(page,'다음').click()
 await expect(page.locator('.badges')).toContainText('마무리 복습')
 await answer(page,'listen',true,word)
 await button(page,'다음').click()
 await expect(page.locator('.score')).toHaveText('50%')
 const {buildProgress}=await import('../src/domain/progress')
 const p=buildProgress((await guest(page)).attempts)
 const meaning=p.tracks.get(word.id+'|0')!,listening=p.tracks.get(word.id+'|2')!
 expect(meaning.errors).toHaveLength(0)
 expect(+listening.card.due).toBeLessThan(+meaning.card.due)
 expect(p.wrong).toEqual([listening])
 for(let round=0;round<2;round++){
  await page.goto('/#review/wrong')
  const list=page.locator('.entry-main')
  await expect(list).toHaveCount(1)
  await expect(list).toContainText('듣기')
  await page.getByText('내 오답 보기').click()
  await expect(page.locator('.error-record')).toContainText('정답 · 커피')
  await expect(page.locator('.error-record')).toContainText('내 답 ·')
  await button(page,'이 문제 복습').click()
  await expect(page.locator('.badges')).toContainText('듣고 뜻 고르기')
  await answer(page,'listen',true,word)
  await button(page,'다음').click()
  await expect(page.locator('.score')).toHaveText('100%')
 }
 await page.goto('/#review/wrong')
 await expect(page.getByText('아직 오답이 없어요')).toBeVisible()
 await button(page,'졸업 기록').click()
 await expect(page.locator('.entry-main')).toContainText('듣기')
 await button(page,'이 문제 복습').click()
 await answer(page,'listen',false,word)
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await page.goto('/#review/wrong')
 await expect(page.locator('.entry-main')).toContainText('오답 2회')
 await button(page,'졸업 기록').click()
 await expect(page.locator('.entry-main')).toHaveCount(0)
})
test('R06 — the wrong-note entry keeps its original cloze prompt and solution',async({page})=>{
 await page.setViewportSize({width:320,height:710})
 await seed(page,'blank')
 await answer(page,'blank',false)
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await page.goto('/#review/wrong')
 await page.getByText('내 오답 보기').click()
 const record=page.locator('.error-record')
 await expect(record).toContainText('I _____ coffee.')
 await expect(record).toContainText('정답 · like')
 await button(page,'표현과 해설 보기').click()
 await expect(page.getByRole('dialog')).toContainText('I like coffee.')
 await button(page,'닫기').click()
 await expect(record).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
 await page.screenshot({path:'.local/mistakes-320.png',fullPage:true})
 await button(page,'이 문제 복습').click()
 await answer(page,'blank',true)
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
})
