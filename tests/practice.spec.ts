import { test,expect,type Page } from '@playwright/test'
import {scenes} from '../src/content/scenes'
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

async function seed(page:Page,type:Task,item=getItem(type),lead?:Task,gapLength?:number){
 const bank=[item,...['사과','문','고양이','소년'].map((ko,i)=>({...item,ko,id:'d'+i,en:'word'+i}))]
 const q=question(item,type,bank)
 if(type==='blank'){q.gap=1;if(gapLength)q.gapLength=gapLength}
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
    speak:(u:{text:string,onstart:()=>void,onend:()=>void})=>{w.testSound.push(u.text);u.onstart();setTimeout(()=>u.onend(),60)},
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
 // The UI is optimistic. Check the committed IndexedDB row once its transaction finishes.
 await expect.poll(async()=>{
  const p=await guest(page)
  return {saved:p.attempts[p.sessions[id]?.submitted??''],count:Object.keys(p.attempts).length}
 }).toMatchObject({saved:{type:'write',rating:2,hint:true},count:1})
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
 await expect.poll(async()=>{
  const p=await guest(page)
  return {saved:p.attempts[p.sessions[id]?.submitted??''],count:Object.keys(p.attempts).length}
 }).toMatchObject({saved:{type:'write',result:'correct'},count:1})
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
 await expect(page.locator('.answered')).toContainText('커피가 한 잔 있어요.')
 await page.reload()
 await expect(image).toBeVisible()
 await expect(page.locator('.picture-feedback')).toContainText('내가 쓴 핵심어 · coffee')
 await expect(page.locator('.answered')).toContainText("There's a cup of coffee.")
 await expect(page.locator('.answered')).toContainText('커피가 한 잔 있어요.')
 await expect(page.locator('.solution')).toContainText('커피가 뜨거워요.')
 await expect(button(page,'다음')).toBeInViewport()
 await expect(page.locator('.picture-feedback')).not.toContainText("There's a cup of coffee.")
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
 await page.screenshot({path:'.local/picture-result320.png',fullPage:true})
 await button(page,'내 답 단어 보기').click()
 const own=page.locator('.answered .caption-terms')
 await expect(own).toContainText("There's → There is")
 await expect(own).toContainText('커피 한 잔')
 await button(page,'내 답 단어 접기').click()
 const area=page.getByRole('region',{name:'채점 결과와 해설'})
 const more=button(page,'채점 결과 더 보기')
 const top=button(page,'채점 결과 맨 위로')
 await expect(more).toBeInViewport()
 await more.press('Enter')
 await expect.poll(()=>area.evaluate(node=>node.scrollTop)).toBeGreaterThan(40)
 await area.evaluate(node=>{node.scrollTop=node.scrollHeight})
 await expect(top).toBeInViewport()
 await expect(button(page,'자세한 해설')).toBeInViewport()
 await top.click()
 await expect.poll(()=>area.evaluate(node=>node.scrollTop)).toBeLessThan(2)
 await page.setViewportSize({width:1080,height:1460})
 await expect(more).toHaveCount(0)
 await expect(top).toHaveCount(0)
 await page.setViewportSize({width:320,height:675})
 await expect(more).toBeInViewport()
 await area.evaluate(node=>{node.scrollTop=node.scrollHeight})
 await expect(top).toBeInViewport()
 const viewport=await area.boundingBox()
 expect(viewport!.y+viewport!.height).toBeLessThan((await button(page,'다음').boundingBox())!.y)
 await page.screenshot({path:'.local/picture-more320.png',fullPage:true})
 const examples=page.getByRole('region',{name:'다른 묘사 예시'})
 await expect(examples).toContainText("It's a cup of coffee.")
 await expect(examples).toContainText('커피 한 잔이에요.')
 await expect(button(page,'묘사 예시 듣기')).toBeVisible()
 await button(page,'묘사 예시 단어 보기').click()
 const words=examples.locator('.caption-terms')
 await expect(words).toContainText("It's → It is")
 await words.getByRole('button',{name:/a cup of coffee/}).click()
 const detail=page.getByRole('dialog',{name:'표현 상세'})
 await expect(detail).toContainText("I'd like a cup of coffee.")
 await detail.getByRole('button',{name:'단어장에 저장'}).click()
 await detail.getByRole('button',{name:'닫기'}).click()
 await expect(detail).toHaveCount(0)
 await words.scrollIntoViewIfNeeded()
 await page.screenshot({path:'.local/picture-words320.png',fullPage:true})
 const next=button(page,'다음 묘사 예시')
 await next.press('Enter')
 await expect(examples).toContainText('I see a cup of coffee.')
 await expect(examples).toContainText('커피 한 잔이 보여요.')
 await expect(words).toContainText('보다')
 await expect(words).not.toContainText('It is')
 await button(page,'묘사 예시 듣기').click()
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {testSound:string[]}).testSound.at(-1))).toBe('I see a cup of coffee.')
 await next.click()
 await expect(examples).toContainText('1 / 2')
 await button(page,'이전 묘사 예시').click()
 await expect(examples).toContainText('2 / 2')
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect(button(page,'다음')).toBeInViewport()
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(1)
 await page.evaluate(()=>document.documentElement.style.fontSize='200%')
 expect(await area.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1)
})
test('P11, F04 — illustration answer opens a grammar example and keeps the verb and keyboard focus',async({page})=>{
 await page.setViewportSize({width:320,height:675})
 await seed(page,'describe',{...sentence,id:'base-the-bus-is-at-the-stop',en:'The bus is at the stop.',ko:'버스가 정류장에 있어요.',level:4,topic:'여행',picture:'bus'})
 await page.getByLabel('내 답').fill('The bus has stopped.')
 await button(page,'확인').click()
 await button(page,'내 답 단어 보기').click()
 const own=page.locator('.answered .caption-terms')
 const link=own.getByRole('button',{name:'has stopped · 현재완료 문법 사전 열기'})
 const verb=own.getByRole('button',{name:/stopped.*stop.*멈추다/})
 await expect(verb).toBeVisible()
 await link.scrollIntoViewIfNeeded()
 await page.screenshot({path:'.local/grammar-caption320.png',animations:'disabled',scale:'css'})
 await link.press('Enter')
 const dialog=page.getByRole('dialog',{name:'현재완료'})
 await expect(dialog).toBeVisible()
 await expect(dialog.locator('.grammar-context')).toContainText('has stopped')
 await expect(dialog).toContainText('have / has + 과거분사')
 await page.screenshot({path:'.local/grammar-cue320.png',animations:'disabled',scale:'css'})
 await button(page,'이 문장 속 표현 듣기').click()
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {testSound:string[]}).testSound.at(-1))).toBe('has stopped')
 await button(page,'해설로 돌아가기').click()
 await expect(dialog).toHaveCount(0)
 await expect(link).toBeFocused()
 await verb.click()
 await expect(page.getByRole('dialog',{name:'표현 상세'})).toContainText('멈추다')
 await page.keyboard.press('Escape')
 await expect(button(page,'다음')).toBeInViewport()
 await expect(page.locator('.answered')).toContainText('버스가 멈춰 섰어요.')
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(1)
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
test('P04, F03, R06 — a phrase stays hidden through a hint, resume and a repeat from the wrong-note list',async({page})=>{
 await page.setViewportSize({width:320,height:710})
 const sentence:Item={id:'drill:chores-past:trash',en:'I took out the trash this morning.',ko:'오늘 아침에 쓰레기를 버렸어요.',level:4,grade:1,topic:'일상'}
 await seed(page,'blank',sentence,undefined,2)
 const prompt=page.locator('.prompt [lang="en"]')
 await expect(prompt).toHaveText('I ______ the trash this morning.')
 await expect(page.locator('.exercise')).not.toContainText('took out')
 await button(page,'힌트 보기').click()
 await button(page,'단어 공개').click()
 await expect(page.locator('.hint-box')).toContainText('took…')
 await expect(button(page,'단어 공개')).toBeDisabled()
 await page.getByLabel('내 답').fill('took')
 await page.reload()
 await expect(prompt).toHaveText('I ______ the trash this morning.')
 await expect(page.getByLabel('내 답')).toHaveValue('took')
 await expect(page.locator('.hint-box')).toContainText('사용함')
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await expect(page.locator('.diff')).toContainText('누락 out')
 await expect(page.locator('.solution')).toContainText('빈칸 · took out')
 await page.goto('/#review/wrong')
 await page.getByText('내 오답 보기').click()
 await expect(page.locator('.error-record')).toContainText('I _____ the trash this morning.')
 await expect(page.locator('.error-record')).toContainText('정답 · took out')
 await button(page,'이 문제 복습').click()
 await expect(prompt).toHaveText('I ______ the trash this morning.')
 await page.goto('/#stats')
 await button(page,'오답 1문제 복습하기').click()
 await expect(prompt).toHaveText('I ______ the trash this morning.')
 await page.clock.setFixedTime(new Date(Date.now()+86400000))
 await page.goto('/#home')
 await page.reload()
 await page.getByRole('button',{name:/복습할 표현/}).click()
 await expect(prompt).toHaveText('I ______ the trash this morning.')
 await page.getByLabel('내 답').fill('took out')
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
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
async function modelFixture(page:Page,mode:'available'|'downloadable'|'slow'){
 await page.addInitScript(mode=>{
  const calls={sessions:0,prompts:0,destroyed:0,aborts:0}
  Object.assign(window,{calls})
  Object.defineProperty(window,'LanguageModel',{configurable:true,value:{
   availability:async()=>mode==='downloadable'?mode:'available',
   create:async()=>{
    calls.sessions++
    return {
     prompt:async(_:string,{signal}:{signal:AbortSignal})=>{
      calls.prompts++
      signal.addEventListener('abort',()=>calls.aborts++)
      return mode==='slow'?new Promise(()=>{}):'"paraphrase"'
     },
     destroy(){calls.destroyed++}
    }
   }
  }})
 },mode)
}
const calls=(page:Page)=>page.evaluate(()=>Reflect.get(window,'calls'))
async function submitAlternative(page:Page){
 await seed(page,'write')
 await page.getByLabel('내 답').fill('I enjoy coffee.')
 await button(page,'확인').click()
 await expect(page.locator('.answered mark')).toHaveText('enjoy')
 await expect(page.locator('.solution mark')).toHaveText('like')
}

test('F02 — local advice is optional and can never change the self review or score',async({page})=>{
 await page.setViewportSize({width:320,height:708})
 await modelFixture(page,'available')
 await submitAlternative(page)
 const trigger=button(page,'이 기기의 AI로 비교')
 await expect(trigger).toBeVisible()
 expect(await calls(page)).toMatchObject({sessions:0,prompts:0})
 await page.context().setOffline(true)
 await trigger.click()
 await expect(page.locator('.on-device')).toContainText('핵심 뜻이 비슷해 보여요')
 expect(await calls(page)).toMatchObject({sessions:1,prompts:1,destroyed:1})
 await expect(button(page,'다음')).toBeDisabled()
 const first=Object.values((await guest(page)).attempts)
 expect(first).toHaveLength(1)
 expect(first[0].result).toBe('self')
 expect(first[0].selfOK).toBeUndefined()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
 await page.screenshot({path:'.local/compare320.png',fullPage:true})
 await button(page,'뜻이 맞아요').click()
 await button(page,'다음').click()
 await expect(page.locator('.score')).toHaveText('기록 없음')
 await expect(page.locator('.score-grid')).toContainText('직접 확인1')
 expect(JSON.stringify(await guest(page))).not.toContain('핵심 뜻이 비슷해')
})
test('F02 — no model download and no request on exact, negative or manually compared answers',async({page})=>{
 await modelFixture(page,'downloadable')
 await submitAlternative(page)
 await expect(page.locator('.on-device')).toHaveCount(0)
 await button(page,'다시 연습').click()
 await button(page,'다음').click()
 await answer(page,'write',true)
 await expect(page.locator('.result-label')).toHaveClass(/correct/)
 await expect(page.locator('.on-device')).toHaveCount(0)
 expect(await calls(page)).toMatchObject({sessions:0,prompts:0})
})
test('F02 — cancel, retry or leave a comparison in progress without blocking the manual choice',async({page})=>{
 await modelFixture(page,'slow')
 await submitAlternative(page)
 await button(page,'이 기기의 AI로 비교').click()
 await expect.poll(()=>calls(page)).toMatchObject({prompts:1})
 await button(page,'비교 취소').click()
 await expect.poll(()=>calls(page)).toMatchObject({aborts:1,destroyed:1})
 await button(page,'이 기기의 AI로 비교').click()
 await expect.poll(()=>calls(page)).toMatchObject({prompts:2})
 await button(page,'다시 연습').click()
 await button(page,'다음').click()
 await expect(page.locator('.badges')).toContainText('마무리 복습')
 await expect.poll(()=>calls(page)).toEqual({sessions:2,prompts:2,aborts:2,destroyed:2})
 await answer(page,'write',false)
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await expect(page.locator('.on-device')).toHaveCount(0)
})
test('P02 — accept the alternate spelling without leaking it in the prompt',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 await seed(page,'spelling',{...word,id:'base-lightbulb',en:'lightbulb',ko:'전구'})
 await expect(page.locator('.exercise')).not.toContainText(/light ?bulb/i)
 await page.getByLabel('내 답').fill('light bulb')
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveClass(/correct/)
 await expect(page.locator('.solution')).toContainText('입력한 표기도 맞아요 · light bulb')
 await button(page,'자세한 해설').click()
 await expect(page.locator('.explanation')).toContainText('함께 인정하는 표기')
 await expect(page.locator('.diff')).toHaveCount(0)
})
test('P02 — compare a spelling mistake against the nearest accepted form',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 await seed(page,'spelling',{...word,id:'base-donut',en:'donut',ko:'도넛'})
 await page.getByLabel('내 답').fill('doughut')
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await expect(page.locator('.solution')).toContainText('내 답과 가까운 표기 · doughnut')
 await expect(page.locator('.diff .missing')).toHaveText('n')
 await expect(page.locator('.letter-diff small')).toHaveText('6번째 · 빠진 글자 ‘n’')
 await page.screenshot({path:'.local/letter-diff320.png',animations:'disabled'})
})
for(const grade of [0,1,2,3])for(const level of [3,4])test('P11 — choose ten different scenes and answer them at 320px, level '+level+', grade '+grade,async({page})=>{
 await page.setViewportSize({width:320,height:670})
 await page.goto('/#learn')
 await page.getByRole('button',{name:new RegExp('^Lv. '+level+' ')}).click()
 await page.getByLabel('어휘 수준').selectOption(String(grade))
 await button(page,'그림 묘사').click()
 for(const task of ['객관식','빈칸 채우기','단어 배열','직접 영작'])await button(page,task).click()
 await button(page,'10문제 시작하기').click()
 const seen=new Set<string>()
 for(let n=0;n<10;n++){
  const field=page.getByLabel('내 답')
  await expect(field).toBeVisible()
  const image=page.locator('.exercise .scene')
  await expect(image).toBeInViewport()
  expect((await image.boundingBox())!.width).toBeGreaterThan(200)
  const label=await image.getAttribute('aria-label')
  const data=Object.values(scenes).find(s=>s.label===label)!
  expect(data,label||'missing label').toBeTruthy()
  expect(seen.has(data.label),data.label).toBe(false)
  seen.add(data.label)
  await expect(page.locator('.exercise')).not.toContainText(data.examples[0])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
  if(n===0)await page.screenshot({path:'.local/intro-picture-'+level+'-'+grade+'.png',animations:'disabled'})
  await field.fill(data.examples[0])
  await button(page,'확인').click()
  await expect(page.locator('.result-label')).toHaveText('정답이에요!')
  await expect(page.locator('.picture-feedback')).not.toContainText('내가 쓴 핵심어 · 없음')
  await button(page,'다음').click()
 }
 await expect(button(page,'다음 학습')).toBeVisible()
 expect(seen.size).toBe(10)
})
test('F05 mobile flow keeps the answer and submit target above a reduced visual viewport',async({page})=>{
 await page.setViewportSize({width:360,height:780})
 await seed(page,'write')
 const input=page.getByRole('textbox',{name:'내 답'})
 const submit=button(page,'확인')
 await input.click()
 await input.fill('I like coffee.')
 // Playwright has no software keyboard. Simulate browsers that shrink only
 // the visual viewport and pan it vertically, leaving the layout unchanged.
 const viewport=async(height:number,offsetTop=0,scale=1)=>page.evaluate(values=>{
  const view=window.visualViewport!
  for(const [key,value] of Object.entries(values))Object.defineProperty(view,key,{configurable:true,value})
  view.dispatchEvent(new Event('resize'))
 },{height,offsetTop,scale})
 await viewport(330)
 const inView=async()=>page.evaluate(()=>{
  const visual=window.visualViewport!
  const field=document.querySelector('textarea.answer')!.getBoundingClientRect()
  const confirm=document.querySelector('.study-footer button')!.getBoundingClientRect()
  return field.top>=visual.offsetTop-1&&field.bottom<=confirm.top&&confirm.bottom<=visual.offsetTop+visual.height+1
 })
 await expect.poll(inView).toBe(true)
 await expect(input).toHaveAttribute('enterkeyhint','done')
 await viewport(310,26)
 await expect.poll(inView).toBe(true)
 await viewport(300,0,1.5)
 await expect(page.locator('.study-footer')).toHaveCSS('position','static')
 await viewport(350)
 await expect.poll(inView).toBe(true)
 await input.dispatchEvent('keydown',{key:'Enter',isComposing:true,bubbles:true})
 await expect(input).toHaveValue('I like coffee.')
 await submit.click()
 await viewport(780)
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect(page.locator('.study-footer')).toHaveCSS('position','static')
 await expect(page.locator('.study-shell')).toHaveCSS('padding-bottom','15px')
})
for(const plays of [false,true])test('F03, V06 — charge an audio hint only when speech starts, retry '+plays,async({page})=>{
 const id=await seed(page,'spelling')
 const hints=page.locator('.hint-box')
 await button(page,'힌트 보기').click()
 await page.evaluate(()=>{
  const synth=window.speechSynthesis
  let first=true
  synth.speak=utterance=>{
   if(first){
    first=false
    utterance.onerror?.({} as SpeechSynthesisErrorEvent)
    return
   }
   utterance.onstart?.({} as SpeechSynthesisEvent)
  }
 })
 await button(page,'발음 듣기').click()
 await expect(hints.getByRole('status')).toContainText('힌트 사용으로 기록하지 않았어요')
 await expect(hints).not.toContainText('사용함')
 if(plays){
  await button(page,'발음 듣기').click()
  await expect(hints).toContainText('사용함')
  await button(page,'힌트 재생 중지').click()
  await expect(hints.getByRole('status')).toHaveCount(0)
 }
 await page.getByLabel('내 답').fill('coffee')
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText(plays?'힌트와 함께 맞혔어요!':'정답이에요!')
 await expect.poll(async()=>{
  const profile=await guest(page)
  return profile.attempts[profile.sessions[id]?.submitted??'']
 }).toMatchObject({result:'correct',hint:plays,rating:plays?2:3})
})
for(const type of ['spelling','write'] as const)test('C03 — bookmark folder from '+type+' feedback reopens the right list and preserves the attempt',async({page})=>{
 const item=getItem(type)
 const session=await seed(page,type)
 const folder='점심 / 회화 #1'
 if(type==='write')await page.setViewportSize({width:320,height:720})
 await answer(page,type,true)
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect(button(page,'폴더 변경')).toHaveCount(0)
 await button(page,'단어장에 저장').click()
 await expect(button(page,'저장한 폴더 열기 · 기본')).toBeVisible()
 await button(page,'폴더 변경').click()
 const dialog=page.getByRole('dialog',{name:'저장 폴더 변경'})
 await expect(dialog.getByRole('button',{name:'기본',exact:true})).toBeDisabled()
 const input=dialog.getByRole('searchbox')
 await input.fill('  '+folder+'  ')
 if(type==='write')await page.screenshot({path:'.local/choose-folder320.png',animations:'disabled'})
 await dialog.getByRole('button',{name:'‘'+folder+'’ 만들고 이동'}).click()
 await expect(dialog).toHaveCount(0)
 const saved=button(page,'저장한 폴더 열기 · '+folder)
 await expect(saved).toBeVisible()
 await button(page,'폴더 변경').click()
 await input.fill(folder.normalize('NFD'))
 await expect(dialog.getByText(/만들고 이동/)).toHaveCount(0)
 // Native search fields may consume Escape while clearing the query.
 await dialog.getByRole('button',{name:'닫기'}).focus()
 await page.keyboard.press('Escape')
 await expect(dialog).toHaveCount(0)
 await expect(button(page,'다음')).toBeVisible()
 if(type==='write'){
   await expect(page.locator('.toast')).toHaveCount(0)
   await page.screenshot({path:'.local/saved-feedback320.png',animations:'disabled'})
   expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy()
 }
 await saved.click()
 await expect(page).toHaveURL(/#words\/folder$/)
 expect(JSON.stringify(await page.evaluate(()=>history.state))).not.toContain(folder)
 await expect(button(page,'폴더별 진도 보기')).toContainText(folder)
 await page.reload()
 await expect(button(page,'폴더별 진도 보기')).toContainText(folder)
 await expect(page.locator('.entry')).toHaveCount(1)
 await expect(page.locator('.entry')).toContainText(item.en)
 if(type==='write')await page.screenshot({path:'.local/lesson-folder320.png',animations:'disabled'})
 await button(page,'학습으로 돌아가기').click()
 await expect(page).toHaveURL(new RegExp('#study/'+session+'$'))
 await expect(saved).toBeVisible()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await button(page,'폴더 변경').click()
 await dialog.getByRole('button',{name:'기본',exact:true}).click()
 await expect(button(page,'저장한 폴더 열기 · 기본')).toBeVisible()
 await button(page,'다음').click()
 await expect(page.locator('.score')).toHaveText('100%')
 const p=await guest(page)
 expect(p.meta[item.id]).toMatchObject({saved:true,folder:'기본'})
 expect(Object.keys(p.attempts)).toHaveLength(1)
})
test('C03, F04 — open the saved word inside a sentence and return to the same feedback offline',async({page,context})=>{
 const session=await seed(page,'write')
 await page.evaluate(()=>navigator.serviceWorker.ready)
 await context.setOffline(true)
 await answer(page,'write',true)
 await button(page,'단어장에 저장').click()
 await button(page,'폴더 변경').click()
 const longFolder='회화'.repeat(40)
 await page.getByRole('searchbox').fill(longFolder)
 await page.getByRole('button',{name:/만들고 이동/}).click()
 await expect(button(page,'저장한 폴더 열기 · '+longFolder)).toBeVisible()
 await page.setViewportSize({width:320,height:690})
 await page.evaluate(()=>{document.documentElement.style.fontSize='200%'})
 const feedback=page.locator('.feedback')
 expect(await feedback.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy()
 await page.evaluate(()=>{document.documentElement.style.fontSize=''})
 await button(page,'자세한 해설').click()
 await page.locator('.word-links').getByRole('button',{name:/coffee/}).click()
 const detail=page.getByRole('dialog',{name:'표현 상세'})
 await detail.getByRole('button',{name:'단어장에 저장'}).click()
 await detail.getByRole('button',{name:'저장한 폴더 열기 · 기본'}).click()
 await expect(page.locator('.entry')).toHaveCount(1)
 await expect(page.locator('.entry-main strong')).toHaveText('coffee')
 await page.goBack()
 await expect(page).toHaveURL(new RegExp('#study/'+session+'$'))
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect(button(page,'저장한 폴더 열기 · '+longFolder)).toBeVisible()
 await button(page,'단어장에서 빼기').click()
 await expect(button(page,'폴더 변경')).toHaveCount(0)
 await button(page,'다음').click()
 await expect(page.locator('.score')).toHaveText('100%')
 const p=await guest(page)
 expect(p.meta[word.id]).toMatchObject({saved:true,folder:'기본'})
 expect(p.meta[sentence.id]).toMatchObject({saved:false,folder:longFolder})
})
test('P07 — a Korean clue separates homophones without exposing the spelling before submission',async({page})=>{
 const sea:Item={id:'base-sea',en:'sea',ko:'바다',topic:'자연',grade:0,level:1}
 await page.setViewportSize({width:320,height:700})
 const id=await seed(page,'dictate',sea)
 await expect(page.locator('.context-clue')).toHaveText('같은 소리 구분 · 바다')
 await expect(page.locator('.exercise')).not.toContainText(/\b(sea|see)\b/i)
 await button(page,'힌트 보기').click()
 await expect(button(page,'일부 뜻')).toHaveCount(0)
 await expect(page.locator('.exercise')).not.toContainText(/\b(sea|see)\b/i)
 await page.reload()
 await expect(page.locator('.context-clue')).toHaveText('같은 소리 구분 · 바다')
 await page.screenshot({path:'.local/listen-cue320.png',animations:'disabled',scale:'css'})
 await page.getByLabel('내 답').fill('see')
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await expect(page.locator('.solution')).toContainText('see · 보다 / sea · 바다')
 await page.screenshot({path:'.local/listen-contrast320.png',animations:'disabled',scale:'css'})
 await button(page,'자세한 해설').click()
 await button(page,'see · 보다').click()
 await expect(page.getByRole('dialog')).toContainText('보다')
 await button(page,'닫기').click()
 await button(page,'다음').click()
 await expect(page.locator('.context-clue')).toHaveText('같은 소리 구분 · 바다')
 await page.getByLabel('내 답').fill('sea')
 await button(page,'확인').click()
 await button(page,'다음').click()
 await expect(page.locator('.score')).toHaveText('0%')
 const p=await guest(page)
 expect(Object.values(p.attempts).filter(a=>a.session===id).map(a=>a.hint)).toEqual([false,false])
})
for(const type of ['repeat','speak'] as const)test('V05, P09, P10 — recognized homophones require confirmation in '+type,async({page})=>{
 const sea:Item={id:'base-sea',en:'sea',ko:'바다',topic:'자연',grade:0,level:1}
 const id=await seed(page,type,sea)
 await page.evaluate(()=>(window as unknown as {testSpeech:string}).testSpeech='see')
 await button(page,'말하기 시작').click()
 await button(page,'동의하고 말하기').click()
 await expect(page.locator('.speech p')).toHaveText('see')
 if(type==='speak')await expect(page.locator('.exercise')).not.toContainText(/\bsea\b/i)
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('인식된 단어를 확인해 보세요')
 await expect(page.locator('.solution')).toContainText('같은 소리의 다른 단어로 인식됐을 수 있어요.')
 await expect(button(page,'다음')).toBeDisabled()
 await page.reload()
 await expect(button(page,'다음')).toBeDisabled()
 await button(page,'맞게 말했어요').click()
 await button(page,'다음').click()
 await expect(page.locator('.score')).toHaveText('기록 없음')
 const p=await guest(page)
 const attempts=Object.values(p.attempts).filter(a=>a.session===id)
 expect(attempts).toHaveLength(1)
 expect(attempts[0]).toMatchObject({result:'self',rating:3,selfOK:true,answer:'see'})
})
