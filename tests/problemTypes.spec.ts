import {test,expect,type Locator} from '@playwright/test'
import {studyConnection,waitForOfflinePack} from './offline'
import {button,guest,restoreGuest,seed,sentence} from './studySetup'
import {begin,setSession} from '../src/domain/session'
import {emptyMeta,initialProfile,taskTypes,type Item} from '../src/domain/model'
import {question} from '../src/domain/plan'

const hintNames:Record<string,string>={
 '첫 글자':'글자','다음 글자':'글자','글자 수':'길이','단어 공개':'단어','발음 듣기':'음성',
 '일부 뜻':'뜻','예문':'예문','문법':'문법','학습 팁':'팁',
}

for(const type of taskTypes)test('U09, F03 — mobile flow checks available hints and the full reveal for '+type,async({page,hasTouch})=>{
 await page.setViewportSize({width:390,height:780})
 const id=await seed(page,type)
 const tap=async(control:Locator)=>{
  if(hasTouch)await control.tap()
  else await control.click()
 }
 const box=page.locator('.hint-box')
 await tap(button(page,'힌트 보기'))
 const buttons=box.locator('.chips button')
 const actions=await buttons.allTextContents()
 expect(actions).toContain('정답 보기')
 if(type==='repeat'){
  expect(actions).toContain('일부 뜻')
  expect(actions).not.toContain('첫 글자')
 }else{
  expect(actions).toEqual(expect.arrayContaining(['첫 글자','글자 수']))
 }
 expect(actions.includes('발음 듣기')).toBe(['spelling','blank','write'].includes(type))
 if(['order','write','dictate','speak','describe'].includes(type))expect(actions).toContain('단어 공개')
 if(['speak','dictate','listen'].includes(type))expect(actions).not.toContain('예문')
 const used:string[]=[]
 for(const label of actions){
  if(label==='정답 보기')continue
  const target=box.getByRole('button',{name:label,exact:true})
  const key=hintNames[label]
  expect(key,label).toBeTruthy()
  await tap(target)
  used.push(key)
  await expect.poll(async()=>(await guest(page)).sessions[id].hints).toEqual(used)
  if(label==='첫 글자'){
   const next=box.getByRole('button',{name:'다음 글자'})
   if(await next.isEnabled()){
    await tap(next)
    used.push('글자')
    await expect.poll(async()=>(await guest(page)).sessions[id].hints).toEqual(used)
   }
  }
 }
 await expect(box).toContainText('사용함')
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
 await page.reload()
 await tap(box.getByRole('button',{name:/힌트 보기.*사용함/}))
 expect((await guest(page)).sessions[id].hints).toEqual(used)
 await tap(button(page,'정답 보기'))
 await expect(page.locator('.result-label')).toBeVisible()
 await expect.poll(async()=>Object.values((await guest(page)).attempts)).toMatchObject([{type,hint:true,result:'revealed'}])
 await expect(button(page,'다음')).toBeEnabled()
 await page.reload()
 await expect(button(page,'다음')).toBeVisible()
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(1)
})

test('U09, F03 — mobile flow keeps hint controls still when narration finishes',{tag:'@phone-only'},async({page})=>{
 await page.setViewportSize({width:390,height:780})
 const id=await seed(page,'write')
 // Complete speech precisely between aiming for a tip and touching it.
 await page.evaluate(async()=>{
  await document.fonts.ready
  window.speechSynthesis.speak=u=>{
   u.onstart?.({} as SpeechSynthesisEvent)
   window.addEventListener('finish-hint',()=>u.onend?.({} as SpeechSynthesisEvent),{once:true})
  }
 })
 await button(page,'힌트 보기').tap()
 const chips=page.locator('.hint-box .chips button')
 const layout=()=>chips.evaluateAll(buttons=>buttons.map(b=>{
  const r=b.getBoundingClientRect()
  return [r.x+scrollX,r.y+scrollY,r.width,r.height]
 }))
 const first=await layout()
 await button(page,'첫 글자').tap()
 await expect(button(page,'다음 글자')).toBeVisible()
 const next=await layout()
 for(const label of ['다음 글자','글자 수','단어 공개'])await button(page,label).tap()
 const tip=button(page,'학습 팁')
 const listen=button(page,'발음 듣기')
 const stop=button(page,'힌트 재생 중지')
 for(const width of [390,320,360,375,412,430]){
  await page.setViewportSize({width,height:780})
  const initial=await layout()
  await listen.tap()
  await expect(stop).toBeVisible()
  await expect(listen).toHaveCount(0)
  if(width===390)await button(page,'문법').tap()
  const playing=await layout()
  const point=await tip.evaluate(el=>{
   const r=el.getBoundingClientRect()
   return {x:r.left+r.width/2,y:r.top+r.height/2}
  })
  await page.evaluate(()=>window.dispatchEvent(new Event('finish-hint')))
  await expect(listen).toBeVisible()
  await expect(stop).toHaveCount(0)
  if(width===390){
   const target=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('button')?.innerText,point)
   expect(target).toBe('학습 팁')
   await page.touchscreen.tap(point.x,point.y)
   await expect.poll(async()=>(await guest(page)).sessions[id].hints.at(-1)).toBe('팁')
  }
  expect(playing).toEqual(initial)
  expect(await layout()).toEqual(initial)
 }
 expect(next).toEqual(first)
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
 await expect(page.locator('.result-label')).toHaveCount(0)
 await button(page,'정답 보기').tap()
 await expect.poll(async()=>Object.values((await guest(page)).attempts)).toMatchObject([{result:'revealed'}])
})

test('P03, M06, U09 — mobile flow can read and select the last long answer at 200% text',async({page})=>{
 await page.setViewportSize({width:320,height:680})
 const options=[
  '기차가 역을 떠나기 전에 모든 승객이 자기 좌석에 가방을 놓고 내렸어요.',
  '길이 미끄러웠지만 버스는 원래 계획했던 시간보다 한 시간 일찍 도착했어요.',
  '비가 그친 뒤에도 강물은 계속 불어나서 우리는 도서관에서 기다렸어요.',
  '오늘 아침에 눈이 많이 내려서 역으로 가는 첫 버스가 예상보다 늦게 왔어요.',
 ]
 const item:Item={id:'user-long-choice',level:6,grade:3,topic:'여행',ko:options[3],en:'Heavy snow delayed the first bus to the station this morning.'}
 const q=question(item,'choice',options.map((ko,i)=>({...item,id:'case-'+i,ko,en:'An alternate sentence '+i+'.'})))
 q.choices=options
 const session=begin('긴 보기',[q])
 const profile=setSession(initialProfile(),session)
 profile.meta[item.id]={...emptyMeta(),custom:item,updated:Date.now()}
 await restoreGuest(page,profile,session.id)
 const choices=page.locator('.choices button')
 await expect(choices).toHaveCount(4)
 await page.evaluate(()=>{document.documentElement.style.fontSize='200%'})
 const last=choices.last()
 await last.evaluate(el=>el.scrollIntoView({block:'center'}))
 await expect(button(page,'확인')).toBeDisabled()
 const bottom=await last.evaluate(el=>el.getBoundingClientRect().bottom)
 const footer=await page.locator('.study-footer').evaluate(el=>el.getBoundingClientRect().top)
 expect(bottom).toBeLessThanOrEqual(footer+1)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(321)
 expect(await choices.evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1&&el.clientHeight>=44))).toBe(true)
 await last.click({position:{x:8,y:18}})
 await expect(last).toHaveAttribute('aria-pressed','true')
 await expect(choices.locator('svg')).toHaveCount(1)
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect(button(page,'다음')).toBeInViewport()
})

test('P05, M05, U04 — mobile flow treats repeated words separately on resume and when undoing one tap',async({page,context})=>{
 await page.setViewportSize({width:320,height:660})
 const item:Item={...sentence,id:'user-order',picture:undefined,en:'I know that you know me.',ko:'네가 나를 안다는 걸 알아.'}
 const id=await seed(page,'order',item)
 const bank=page.locator('.word-pool')
 const chosen=page.locator('.drop-zone')
 const words=(label:string)=>bank.getByRole('button',{name:label,exact:true})
 const twins=words('know')
 await expect(twins).toHaveCount(2)
 await words('I').click()
 await twins.nth(1).click()
 await words('that').click()
 await words('you').click()
 await twins.first().click()
 await expect(chosen.getByRole('button')).toHaveText(['I','know','that','you','know'])
 await expect(bank.locator('button:disabled')).toHaveCount(5)
 await chosen.getByRole('button',{name:'know'}).first().click()
 await expect(twins.first()).toBeDisabled()
 await expect(twins.nth(1)).toBeEnabled()
 await expect(button(page,'확인')).toBeDisabled()
 await expect.poll(async()=>(await guest(page)).sessions[id].order.length).toBe(4)
 const before=(await guest(page)).sessions[id].order
 await waitForOfflinePack(page)
 await studyConnection(context)
 await page.reload()
 await expect(chosen.getByRole('button')).toHaveText(['I','that','you','know'])
 expect((await guest(page)).sessions[id].order).toEqual(before)
 await expect(twins.first()).toBeDisabled()
 await expect(twins.nth(1)).toBeEnabled()
 await button(page,'다시 배열하기').click()
 await expect(chosen.getByRole('button')).toHaveCount(0)
 for(const part of ['I','know','that','you','know','me.']){
  await words(part).and(bank.locator('button:enabled')).first().click()
 }
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect.poll(async()=>Object.keys((await guest(page)).attempts).length).toBe(1)
})

test('P11, U09 — mobile flow never grades an unavailable picture and can save the draft or switch to text',async({page,context})=>{
 await page.setViewportSize({width:320,height:700})
 const item:Item={...sentence,id:'user-old-picture',picture:'removed-scene'}
 const session=begin('이전 그림 연습',[question(item,'describe',[])])
 session.draft='I like'
 const profile=setSession(initialProfile(),session)
 profile.meta[item.id]={...emptyMeta(),custom:item,updated:Date.now()}
 await restoreGuest(page,profile,session.id)
 await expect(page.getByRole('heading',{name:/그림을 찾지 못했어요/})).toBeVisible()
 await expect(button(page,'확인')).toHaveCount(0)
 await expect(button(page,'힌트 보기')).toHaveCount(0)
 await expect(page.getByText('I like',{exact:true})).toBeVisible()
 await page.keyboard.press('Enter')
 await page.keyboard.press('Alt+h')
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
 await button(page,'채점 없이 나가기').click()
 await expect(button(page,'이어서 학습하기')).toBeVisible()
 await waitForOfflinePack(page)
 await studyConnection(context)
 await page.reload()
 await button(page,'이어서 학습하기').click()
 await button(page,'입력 문제로 바꾸기').click()
 await expect(page.locator('.badges')).toContainText('대체 문제')
 const field=page.getByLabel('내 답')
 await expect(field).toHaveValue('I like')
 await field.fill(item.en)
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect.poll(async()=>Object.values((await guest(page)).attempts)).toMatchObject([{type:'write',result:'correct'}])
})
for(const type of ['repeat','speak'] as const)test('U05, P09, P10, V06 — mobile flow can retry after permission denial, capture errors and an interruption in '+type,async({page})=>{
 await page.setViewportSize({width:390,height:760})
 await seed(page,type)
 await page.evaluate(()=>{
  type Fake={
   onerror?:(event:{error:string})=>void
   onresult?:(event:{results:{transcript:string}[][]})=>void
   onend?:()=>void
   start():void
  }
  const w=window as unknown as {SpeechRecognition:{prototype:Fake},late?:()=>void}
  let count=0
  w.SpeechRecognition.prototype.start=function(){
   count++
   document.body.dataset.starts=String(count)
   if(count===1)throw new DOMException('Permission denied','NotAllowedError')
   const code=['','not-allowed','no-speech','audio-capture','network','service-not-allowed'][count-1]
   if(code){this.onerror?.({error:code});return}
   if(count===7){
    const callback=this.onresult
    w.late=()=>callback?.({results:[[{transcript:'This recording was cancelled.'}]]})
    return
   }
   if(count===8)return
   this.onresult?.({results:[[{transcript:'I like coffee.'}]]})
   this.onend?.()
  }
 })
 const exercise=page.locator('.exercise')
 const mic=button(page,'말하기 시작')
 const prompt=page.locator('.speech p')
 const check=button(page,'확인')
 const messages=['마이크 접근이 꺼져','마이크 접근이 꺼져','말소리를 듣지 못했어요','마이크를 사용할 수 없어요','음성 인식 서비스에 연결하지 못했어요','영어 음성 인식을 사용할 수 없어요']
 for(const [index,message] of messages.entries()){
  await mic.click()
  if(index===0)await button(page,'동의하고 말하기').click()
  await expect(prompt).toContainText(message)
  await expect(check).toBeDisabled()
  await expect(mic).toBeEnabled()
  if(type==='speak')await expect(exercise).not.toContainText(sentence.en)
  expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
 }
 await mic.click()
 await expect(button(page,'말하기 중지')).toBeVisible()
 await page.evaluate(()=>{
  window.dispatchEvent(new Event('pagehide'))
  window.dispatchEvent(new Event('pageshow'))
  ;(window as unknown as {late:()=>void}).late()
 })
 await expect(prompt).toContainText('음성 인식을 중단했어요')
 await expect(page.locator('body')).toHaveAttribute('data-starts','7')
 await expect(check).toBeDisabled()
 await mic.click()
 await expect(prompt).toContainText('듣고 있어요')
 await button(page,'말하기 중지').click()
 await expect(prompt).toContainText('말소리를 듣지 못했어요')
 await mic.click()
 await expect(prompt).toHaveText(sentence.en)
 await expect(exercise).not.toContainText('This recording was cancelled.')
 await check.click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect.poll(async()=>Object.values((await guest(page)).attempts)).toMatchObject([{type,result:'correct',answer:sentence.en}])
})

test('U05, P08, V06 — mobile flow cannot score an unheard choice, and can switch after playback fails',async({page})=>{
 const id=await seed(page,'listen',sentence,'choice')
 const answer=page.locator('.choices button').filter({hasText:sentence.ko})
 await answer.click()
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await page.evaluate(()=>{
  window.speechSynthesis.speak=u=>u.onerror?.({} as SpeechSynthesisErrorEvent)
 })
 await button(page,'다음').click()
 await expect(page.getByText(/음성을 재생하지 못했어요/)).toBeVisible()
 await expect(page.locator('.exercise')).not.toContainText(sentence.en)
 await answer.click()
 await expect(button(page,'확인')).toBeDisabled()
 await button(page,'느리게 듣기').click()
 await expect(page.getByText(/음성을 재생하지 못했어요/)).toBeVisible()
 await expect(button(page,'힌트 보기')).toHaveCount(0)
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(1)
 await button(page,'입력 문제로 바꾸기').click()
 await expect(page.locator('.badges')).toContainText('대체 문제')
 await expect(button(page,'확인')).toBeDisabled()
 await expect(page.locator('.exercise')).toContainText(sentence.en)
 await answer.click()
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect.poll(async()=>Object.values((await guest(page)).attempts).map(a=>a.type)).toEqual(['choice','choice'])
 expect((await guest(page)).sessions[id].queue[1].backup).toBe('listen')
})
for(const revised of [false,true])test('M05, D05 — mobile flow resumes the '+(revised?'revised':'original')+' word order after a lesson edit',async({page})=>{
 await page.setViewportSize({width:320,height:660})
 const entry:Item={id:'drill:task-next:study-chapter',level:4,grade:2,topic:'학교',
  en:revised?"I'll read the next chapter after that.":"I'll read the next chapter next.",
  ko:revised?'그러고 나서 제가 다음 장을 읽을게요.':'다음에는 제가 다음 장을 읽을게요.'}
 const q=question(entry,'order',[entry])
 if(revised)q.edition=1
 const s={...begin('문장 복원',[q]),order:[0,1,2,3]}
 await restoreGuest(page,setSession(initialProfile(),s),s.id,true)
 await expect(page.locator('.exercise')).toContainText(entry.ko)
 const parts=entry.en.split(' ')
 const chosen=page.locator('.drop-zone button')
 await expect(chosen).toHaveText(parts.slice(0,4))
 await expect(page.locator('.word-pool button:not(.undo)')).toHaveText(q.words.map(i=>parts[i]))
 await page.locator('.word-pool').getByRole('button',{name:'chapter',exact:true}).click()
 await expect.poll(async()=>(await guest(page)).sessions[s.id].order).toEqual([0,1,2,3,4])
 await page.reload()
 await expect(chosen).toHaveText(parts.slice(0,5))
 for(const part of parts.slice(5))await page.locator('.word-pool').getByRole('button',{name:part,exact:true}).click()
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect(page.locator('.solution')).toContainText(entry.en)
 await button(page,'다음').click()
 await expect(page.locator('.score')).toHaveText('100%')
 const [attempt]=Object.values((await guest(page)).attempts)
 expect(attempt.answer).toBe(entry.en)
 expect(attempt.edition).toBe(q.edition)
})
test('V01, V06 — mobile flow keeps a first answer when a speech retry fails and releases playback before recording',async({page})=>{
 const id=await seed(page,'repeat')
 await page.evaluate(()=>{
  const audioSession={type:'auto'}
  Object.defineProperty(navigator,'audioSession',{value:audioSession,configurable:true})
  type Fake={
   onresult?:(e:{results:{transcript:string}[][]})=>void
   onerror?:(e:{error:string})=>void
   onend?:()=>void
   start():void
   stop():void
  }
  let calls=0
  const w=window as unknown as {SpeechRecognition:{prototype:Fake}}
  w.SpeechRecognition.prototype.stop=()=>{}
  w.SpeechRecognition.prototype.start=function(){
   document.body.dataset.micSession=audioSession.type
   if(++calls===1){
    this.onresult?.({results:[[{transcript:'I like coffee.'}]]})
    this.onend?.()
   }else if(calls===2)this.onerror?.({error:'no-speech'})
   else if(calls===4)this.onresult?.({results:[[{transcript:'I like tea.'}]]})
  }
  Object.defineProperty(window.speechSynthesis,'speak',{value:(u:SpeechSynthesisUtterance)=>{
   document.body.dataset.ttsSession=audioSession.type
   u.onstart?.({} as SpeechSynthesisEvent)
  }})
 })
 const mic=button(page,'말하기 시작')
 const stop=button(page,'말하기 중지')
 const check=button(page,'확인')
 const output=page.locator('.speech')
 await page.locator('.prompt').getByRole('button',{name:'발음 듣기'}).click()
 await expect(page.locator('body')).toHaveAttribute('data-tts-session','playback')
 await mic.click()
 await button(page,'동의하고 말하기').click()
 await expect(page.locator('body')).toHaveAttribute('data-mic-session','auto')
 await expect(output).toContainText(sentence.en)
 await mic.click()
 await expect(output).toContainText('말소리를 듣지 못했어요')
 await expect(output).toContainText(sentence.en)
 await expect(check).toBeEnabled()
 await mic.click()
 await expect(stop).toBeVisible()
 await expect(check).toBeDisabled()
 await stop.blur()
 await page.keyboard.press('Enter')
 await expect(check).toBeDisabled()
 await stop.click()
 await expect(output).toContainText('이전 답을 유지했어요.')
 await expect(check).toBeEnabled()
 await expect.poll(async()=>(await guest(page)).sessions[id].draft).toBe(sentence.en)
 await mic.click()
 await expect(output).toContainText('I like tea.')
 await expect(check).toBeEnabled()
 await expect.poll(async()=>(await guest(page)).sessions[id].draft).toBe('I like tea.')
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
})
test('V06 P10 — mobile flow survives an aborted start, keeps the transcript editable and ignores late callbacks',async({page})=>{
 const id=await seed(page,'speak')
 await page.evaluate(()=>{
  type Fake={
   onstart?:(()=>void)|null
   onresult?:(e:{results:{transcript:string}[][]})=>void
   onerror?:(e:{error:string})=>void
   start():void
  }
  const w=window as unknown as {SpeechRecognition:{prototype:Fake},late?:()=>void}
  let n=0
  w.SpeechRecognition.prototype.onstart=null
  w.SpeechRecognition.prototype.start=function(){
   const current=++n
   document.body.dataset.starts=String(n)
   if(current!==2){
    const previous=this.onresult
    w.late=()=>previous?.({results:[[{transcript:'Late recognition.'}]]})
    this.onerror?.({error:'aborted'})
   }else{
    this.onstart?.()
    this.onresult?.({results:[[{transcript:'I like tea.'}]]})
    this.onerror?.({error:'aborted'})
   }
  }
 })
 const start=button(page,'말하기 시작')
 await start.click()
 await button(page,'동의하고 말하기').click()
 const output=page.locator('.speech')
 await expect(output).toContainText('인식이 중단됐어요')
 await expect(output).not.toContainText('접근이 꺼져')
 await expect(button(page,'확인')).toBeDisabled()
 await expect(page.locator('.exercise')).not.toContainText(sentence.en)
 await start.click()
 await expect(output).toContainText('I like tea.')
 await start.click()
 await expect(output).toContainText('이전 답을 유지했어요')
 await button(page,'입력 문제로 바꾸기').click()
 await page.evaluate(()=>{(window as unknown as {late:()=>void}).late()})
 const box=page.getByRole('textbox',{name:'내 답'})
 await expect(box).toHaveValue('I like tea.')
 await expect(page.locator('body')).toHaveAttribute('data-starts','3')
 await expect.poll(async()=>(await guest(page)).sessions[id].draft).toBe('I like tea.')
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
 await box.fill(sentence.en)
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveText('정답이에요!')
 await expect.poll(async()=>Object.values((await guest(page)).attempts)).toMatchObject([{type:'write',result:'correct',answer:sentence.en}])
})
test('V06 P10 — mobile flow on Apple can start after a spoken cue, cancel it and keep a failed retry out of scores',async({page})=>{
 const id=await seed(page,'speak')
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/27.2 Mobile/15E148 Safari/604.1',configurable:true})
  const audioSession={type:'auto'}
  Object.defineProperty(navigator,'audioSession',{value:audioSession,configurable:true})
  const w=window as unknown as {
   SpeechRecognition:{prototype:{
    onstart?:(()=>void)|null
    onresult?:(e:{results:{transcript:string}[][]})=>void
    onerror?:(e:{error:string})=>void
    onend?:()=>void
    start():void
   }}
   releaseCue:()=>void
  }
  let tries=0
  window.speechSynthesis.speak=(u)=>{
   document.body.dataset.prompt=u.text
   u.onstart?.({} as SpeechSynthesisEvent)
   w.releaseCue=()=>u.onend?.({} as SpeechSynthesisEvent)
  }
  w.SpeechRecognition.prototype.onstart=null
  w.SpeechRecognition.prototype.start=function(){
   document.body.dataset.starts=String(++tries)
   document.body.dataset.capture=audioSession.type
   if(tries===1){this.onerror?.({error:'aborted'});return}
   this.onstart?.()
   this.onresult?.({results:[[{transcript:'I like coffee.'}]]})
   this.onend?.()
  }
 })
 const mic=button(page,'말하기 시작')
 const stop=button(page,'말하기 중지')
 const retry=button(page,'‘Ready’ 안내 후 다시 말하기')
 const release=()=>page.evaluate(()=>(window as unknown as {releaseCue:()=>void}).releaseCue())
 const body=page.locator('body')
 await mic.click()
 await expect(retry).toHaveCount(0)
 await button(page,'동의하고 말하기').click()
 await expect(page.locator('.speech')).toContainText('인식이 중단')
 await retry.click()
 await expect(body).toHaveAttribute('data-prompt','Ready.')
 await expect(body).toHaveAttribute('data-starts','1')
 await expect(button(page,'확인')).toBeDisabled()
 await expect(page.locator('.exercise')).not.toContainText(sentence.en)
 await stop.click()
 await release()
 await expect(body).toHaveAttribute('data-starts','1')
 await retry.click()
 await expect(stop).toBeVisible()
 await release()
 await expect(body).toHaveAttribute('data-starts','2')
 await expect(body).toHaveAttribute('data-capture','auto')
 await expect(button(page,'확인')).toBeEnabled()
 await expect.poll(async()=>(await guest(page)).sessions[id].draft).toBe(sentence.en)
 await retry.click()
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
 await release()
 await expect(body).toHaveAttribute('data-starts','2')
 await expect(page.locator('.speech')).toContainText('이전 답을 유지했어요.')
 await retry.click()
 await button(page,'입력 문제로 바꾸기').click()
 await release()
 await expect(body).toHaveAttribute('data-starts','2')
 await expect(page.getByLabel('내 답')).toHaveValue(sentence.en)
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
 await button(page,'확인').click()
 await expect.poll(async()=>Object.values((await guest(page)).attempts)).toMatchObject([{type:'write',answer:sentence.en,result:'correct'}])
})

test('V06 P10 — mobile flow distinguishes first permission, a stalled Apple retry and a final answer from an interim transcript',async({page})=>{
 const id=await seed(page,'speak')
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'userAgent',{value:'iPhone',configurable:true})
  const log=document.body.dataset
  type Result={results:((Array<{transcript:string}>)&{isFinal:boolean})[]}
  type Fake={onstart?:()=>void,onresult?:(e:Result)=>void,onend?:()=>void,onerror?:(e:{error:string})=>void,
   interimResults:boolean,continuous:boolean,start:()=>void}
  const w=window as unknown as {SpeechRecognition:{prototype:Fake},late:()=>void,finish:()=>void}
  let n=0
  const event=(transcript:string,isFinal=true)=>({results:[Object.assign([{transcript}],{isFinal})]})
  window.speechSynthesis.cancel=()=>{log.cancelled='yes'}
  w.SpeechRecognition.prototype.onstart=undefined
  w.SpeechRecognition.prototype.start=function(){
   log.starts=String(++n)
   log.openDialog=String(!!document.querySelector('dialog[open]'))
   log.mode=String(this.interimResults)+'/'+String(this.continuous)
   this.onstart?.()
   if(n===1)this.onerror?.({error:'aborted'})
   if(n===2){
    this.onresult?.(event('Hello'))
    this.onend?.()
   }
   if(n===3){
    const stale=this.onresult
    w.late=()=>stale?.(event('Stale'))
   }
   if(n===4){
    this.onresult?.(event('Good',false))
    w.finish=()=>{this.onresult?.(event('Good morning'));this.onend?.()}
   }
   if(n===5)this.onerror?.({error:'not-allowed'})
  }
 })
 const start=button(page,'말하기 시작')
 const prompt=page.locator('.speech p')
 const submit=button(page,'확인')
 const body=page.locator('body')
 await start.click()
 await expect(body).not.toHaveAttribute('data-starts',/.+/)
 await button(page,'동의하고 말하기').click()
 await expect(body).toHaveAttribute('data-open-dialog','false')
 await expect(body).toHaveAttribute('data-mode','true/false')
 await expect(body).not.toHaveAttribute('data-cancelled','yes')
 await expect(prompt).toContainText('음성 인식을 중단했어요')
 await expect(submit).toBeDisabled()
 await start.click()
 await expect(prompt).toHaveText('Hello')
 await expect.poll(async()=>(await guest(page)).sessions[id].draft).toBe('Hello')
 await page.clock.install()
 await start.click()
 await expect(prompt).toContainText('듣고 있어요')
 await page.clock.fastForward(11000)
 await expect(prompt).toContainText('말소리가 전달되지 않았어요')
 await expect(body).toHaveAttribute('data-starts','3')
 await start.click()
 await expect(prompt).toContainText('듣고 있어요')
 await page.evaluate(()=>(window as unknown as {late:()=>void}).late())
 await page.clock.fastForward(13000)
 await expect(prompt).toContainText('듣고 있어요')
 await expect(submit).toBeDisabled()
 expect((await guest(page)).sessions[id].draft).toBe('Hello')
 await page.evaluate(()=>(window as unknown as {finish:()=>void}).finish())
 await expect(prompt).toHaveText('Good morning')
 await expect(submit).toBeEnabled()
 await start.click()
 await expect(prompt).toContainText('마이크 접근이 꺼져')
 await expect(button(page,'‘Ready’ 안내 후 다시 말하기')).toHaveCount(0)
 await button(page,'입력 문제로 바꾸기').click()
 await expect(page.getByLabel('내 답')).toHaveValue('Good morning')
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
})
test('V06 P09 — mobile flow discards late Apple speech preparation after pause or text fallback',async({page})=>{
 await seed(page,'repeat')
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'userAgent',{value:'iPhone',configurable:true})
  Object.assign(window.SpeechSynthesisUtterance.prototype,{volume:1})
  const log=document.body.dataset
  let starts=0
  type Fake={start:()=>void,onresult?:(e:{results:{transcript:string}[][]})=>void,onend?:()=>void}
  const w=window as unknown as {SpeechRecognition:{prototype:Fake},finish:()=>void}
  w.SpeechRecognition.prototype.start=function(){
   log.starts=String(++starts)
   this.onresult?.({results:[[{transcript:'Hello'}]]});this.onend?.()
  }
  window.speechSynthesis.speak=u=>{
   const end=u.onend?.bind(u)
   log.route=[u.text,String(u.volume),String(u.voice?.localService)].join('/')
   w.finish=()=>end?.({} as SpeechSynthesisEvent)
  }
 })
 const mic=button(page,'말하기 시작')
 const body=page.locator('body')
 const end=()=>page.evaluate(()=>(window as unknown as {finish:()=>void}).finish())
 await mic.click()
 await button(page,'동의하고 말하기').click()
 await expect(page.locator('.speech p')).toHaveText('Hello')
 await mic.click()
 await expect(body).toHaveAttribute('data-route','Ready./0/true')
 await expect(button(page,'확인')).toBeDisabled()
 await page.evaluate(()=>window.dispatchEvent(new Event('dayling-pause')))
 await end()
 await expect(page.locator('.speech')).toContainText('이전 답을 유지했어요')
 await expect(body).toHaveAttribute('data-starts','1')
 await mic.click()
 await expect(button(page,'말하기 중지')).toBeVisible()
 await button(page,'입력 문제로 바꾸기').click()
 await end()
 await expect(page.getByLabel('내 답')).toHaveValue('Hello')
 await expect(body).toHaveAttribute('data-starts','1')
 expect(Object.keys((await guest(page)).attempts)).toHaveLength(0)
})
