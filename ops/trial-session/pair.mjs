import {expect as baseExpect} from '@playwright/test'
import {strict as assert} from 'node:assert'
const expect=baseExpect.configure({timeout:24000})
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const anchor=(p,name)=>p.getByRole('link',{name,exact:true})
const level=(p,n)=>p.locator('.levels button').nth(n-1)
const query=p=>p.getByLabel('주제 직접 입력')
const grade=p=>p.getByLabel('어휘 수준')
const exact=p=>p.getByRole('button',{name:/^정확히 일치/})
const exchange=r=>/\/rest\/v1\/rpc\/dayling_exchange(?:_page)?$/.test(r.url())&&r.status()===200
async function go(p,name){
 await anchor(p,name).click()
 if(name==='학습')await expect(query(p)).toBeVisible()
 if(name==='홈')await expect(p.locator('.goal-sub').filter({hasText:'푼 문제'})).toBeVisible()
}
async function count(p){
 await go(p,'홈')
 const q=p.locator('.goal-sub').filter({hasText:'푼 문제'}).locator('strong')
 await expect(q).toHaveText(/^\d+문제$/)
 return parseInt(await q.innerText(),10)
}
async function selectOne(p,name){
 const target=p.locator('.type-options').getByRole('button',{name,exact:true})
 if(await target.getAttribute('aria-pressed')!=='true')await target.click()
 for(const label of await p.locator('.type-options button[aria-pressed=true]').allInnerTexts()){
  if(label.trim()!==name)await p.locator('.type-options').getByRole('button',{name:label.trim(),exact:true}).click()
 }
 await expect(target).toHaveAttribute('aria-pressed','true')
 await expect(p.locator('.type-options button[aria-pressed=true]')).toHaveCount(1)
}
async function filters(p){
 await go(p,'학습')
 return {level:await p.locator('.levels button').evaluateAll(els=>1+els.findIndex(el=>el.getAttribute('aria-pressed')==='true')),
 types:await p.locator('.type-options [aria-pressed=true]').allInnerTexts(),grade:await grade(p).inputValue(),
 query:await query(p).inputValue(),topic:await p.locator('.topic-options [aria-pressed=true]').count(),
 size:await p.locator('aside .chips [aria-pressed=true]').allInnerTexts()}
}
async function restore(p,initial){
 await go(p,'학습')
 await query(p).fill('')
 await level(p,initial.level).click()
 const savedType=initial.types[0].trim()
 // A manually selected exercise can remain in preferences after switching
 // to a level where the selector normally hides it. Select on a compatible level first.
 if(!(await p.locator('.type-options').getByRole('button',{name:savedType,exact:true}).count())){
  for(const n of [4,1,3,2,5,6,7,8]){
   await level(p,n).click()
   if(await p.locator('.type-options').getByRole('button',{name:savedType,exact:true}).count())break
  }
 }
 await selectOne(p,savedType)
 await level(p,initial.level).click()
 await grade(p).selectOption(initial.grade)
 assert.deepEqual(await filters(p),initial)
 await go(p,'홈')
}
async function launch(p,word){
 await go(p,'학습')
 await level(p,1).click()
 await grade(p).selectOption('0')
 await selectOne(p,'한국어 → 영어')
 await query(p).fill(word)
 if(await exact(p).isVisible()&&await exact(p).getAttribute('aria-pressed')!=='true')await exact(p).click()
 await expect(btn(p,'1문제 시작하기')).toBeEnabled()
 await btn(p,'1문제 시작하기').click()
 await expect(p.locator('.prompt')).toBeVisible()
}
async function upload(p,edition){
 if(!(await btn(p,'지금 동기화').isVisible()))await btn(p,'설정').click()
 const panel=p.locator('#account')
 await expect(panel).toContainText('Dayling 시험용 · '+edition.app+' ('+edition.id.slice(0,8)+')')
 await expect(panel).toContainText('Pre-A1 ~ C2')
 await expect(btn(p,'초대 관리')).toHaveCount(0)
 const sync=btn(p,'지금 동기화')
 await expect(sync).toBeEnabled()
 await Promise.all([p.waitForResponse(exchange,{timeout:25000}),sync.click()])
 await expect(sync).toBeEnabled()
 await expect(panel).toContainText(/미전송 0건 · 최종 완료/)
 return count(p)
}
async function leave(p){
 await btn(p,'학습 나가기').click()
 await btn(p,'저장하고 나가기').click()
 await expect(btn(p,'설정')).toBeVisible()
}

import {samples,hash} from './samples.mjs'
const voices=p=>p.getByLabel('미국식 영어 음성')
const playbackValue='dayling:course-media'
async function listen(p,button,sample,edition,network=true){
 const path='/api/audio/'+edition.id+'/'+sample.index
 let response
 if(network){
  const [res]=await Promise.all([p.waitForResponse(r=>new URL(r.url()).pathname===path,{timeout:14000}),button.click()])
  response=res
  assert.equal(res.status(),200);assert.match(res.headers()['content-type'],/^audio\/mpeg\b/)
  const data=await res.body()
  assert.equal(data.length,sample.bytes)
  assert.equal(hash(data),sample.hash)
 }else await button.click()

 // Use the native playback notifications below even when a short word has
 // already finished by the time the transport becomes available to Playwright.
 await expect.poll(()=>p.evaluate(()=>window.__daylingListenQA?.ended||0)).toBeGreaterThan(0)
 const status=await p.evaluate(()=>{const last=window.__daylingListenQA;window.__daylingListenQA={ended:0,playing:0,errors:0};return last})
 assert(status.playing>0&&status.ended===1&&!status.errors&&status.duration>0.12)
 await expect(p.getByText('이 기기에서 음성을 재생할 수 없어요.',{exact:true})).toHaveCount(0)
 return {index:sample.index,checkedBytes:!!response,ended:status.ended,rate:status.rate}
}
async function events(p){
 await p.evaluate(()=>{
  if(window.__daylingListenQA)return
  window.__daylingListenQA={ended:0,playing:0,errors:0}
  const original=HTMLMediaElement.prototype.play
  const seen=new WeakSet()
  HTMLMediaElement.prototype.play=function(...args){
   if(!seen.has(this)){
    seen.add(this)
    this.addEventListener('playing',()=>{window.__daylingListenQA.playing++;window.__daylingListenQA.rate=this.playbackRate})
    this.addEventListener('ended',()=>{window.__daylingListenQA.ended++;window.__daylingListenQA.duration=this.duration})
    this.addEventListener('error',()=>{if(this.getAttribute('src'))window.__daylingListenQA.errors++})
   }
   return original.apply(this,args)
  }
 })
}
async function chooseCourseVoice(p){
 await go(p,'홈')
 await btn(p,'설정').click()
 const select=voices(p)
 await expect(select).toBeVisible()
 const previous=await select.inputValue()
 if(previous!==playbackValue)await select.selectOption(playbackValue)
 await expect(select).toHaveValue(playbackValue)
 return previous
}
async function resetVoice(p,previous){
 await go(p,'홈')
 await btn(p,'설정').click()
 if(await voices(p).inputValue()!==previous)await voices(p).selectOption(previous)
 await expect(voices(p)).toHaveValue(previous)
 await go(p,'홈')
}
async function library(p,edition,targets,step){
 const checks=[]
 await events(p)
 checks.push(await listen(p,btn(p,'미리 듣기'),targets.intro,edition))
 await go(p,'단어장')
 await btn(p,'전체 자료').click()
 await p.getByRole('group',{name:'자료 종류'}).getByRole('button',{name:'단어',exact:true}).click()
 const search=p.getByLabel('단어장 검색')
 for(const rec of targets.clips){
  await search.fill(rec.word)
  const row=p.locator('[data-list-row="'+rec.id+'"]')
  await expect(row.locator('.entry-main strong')).toHaveText(rec.word)
  const sound=btn(row,'발음 듣기')
  checks.push(await listen(p,sound,rec,edition))
  if(rec.example){
   await row.locator('.entry-main').click()
   const dialog=p.getByRole('dialog')
   await expect(dialog.getByRole('heading',{name:rec.word,exact:true})).toBeVisible()
   checks.push(await listen(p,btn(dialog,'예문 듣기').first(),rec.example,edition))
   await btn(dialog,'닫기').first().click()
   await expect(dialog).toHaveCount(0)
  }
  step('library-sample',{grade:rec.grade,slot:rec.index,example:rec.example?.index,added:rec.added})
 }
 await search.fill('')
 assert.equal(checks.length,55)
 assert(checks.every(c=>c.checkedBytes&&c.ended===1))
 await go(p,'홈')
 return checks
}
async function single(p,edition,sample,play,willSubmit){
 await launch(p,sample.word)
 await expect(p.locator('.prompt')).toHaveText(sample.word==='bike'?'자전거':'사과(과일)')
 await expect(p.locator('.exercise')).not.toContainText(new RegExp('\\b'+sample.word+'\\b','i'))
 await p.getByLabel('내 답').fill(sample.word)
 willSubmit()
 await btn(p,'확인').click()
 await expect(p.locator('.result-label')).toHaveText('정답이에요!')
 await expect(p.locator('.solution strong').first()).toHaveText(sample.word)
 if(play){
  await events(p)
  await listen(p,btn(p.locator('.solution'),'발음 듣기').first(),sample,edition)
 }
 await btn(p,'다음').click()
 await expect(p.locator('.results')).toBeVisible()
 await btn(p,'홈으로').click()
 await expect(btn(p,'설정')).toBeVisible()
}
export async function checkClients(a,b,edition){
 assert.notEqual(a.context(),b.context())
 const separated=await Promise.all([a,b].map(p=>p.evaluate(()=>localStorage.getItem('dayling.installation'))))
 assert(separated.every(Boolean)&&separated[0]!==separated[1])
 const before=await upload(a,edition)
 assert.equal(await upload(b,edition),before)
 return before
}
export async function exercise(a,b,edition,emit){
 const step=(name,extra={})=>emit({name,...extra})
 const targets=await samples(edition)
 const before=await checkClients(a,b,edition)
 step('baseline',{today:before,isolated:true})
 const initial=await filters(a)
 assert.ok(initial.level>=1&&initial.level<=8&&initial.size.length===1)
 assert(initial.types.length===1&&initial.topic===0&&!initial.query&&/^(?:-1|[0-6])$/.test(initial.grade))
 const calls=[]
 for(const p of [a,b])p.on('response',r=>{if(new URL(r.url()).pathname==='/api/dictionary')calls.push(r.status())})
 step('media-check')
 const prev=await chooseCourseVoice(a)
 let media
 try{
  media=await library(a,edition,targets,step)
  step('sampled',{slots:media.length,ended:media.length,verified:media.filter(c=>c.checkedBytes).length})
  await single(a,edition,targets.trial[0],false,()=>step('first-exercise'))
  await restore(a,initial)
  const first=await upload(a,edition)
  assert.equal(first,before+1)
  const onB=await upload(b,edition)
  assert.equal(onB,first)
  step('first-to-second',{first,onB})
  await chooseCourseVoice(b)
  await single(b,edition,targets.trial[1],true,()=>step('second-exercise'))
  await restore(b,initial)
  await resetVoice(b,prev)
  const second=await upload(b,edition)
  assert.equal(second,first+1)
  const onA=await upload(a,edition)
  assert.equal(onA,second)
  step('second-to-first',{second,onA})
  for(const p of [a,b]){
   await p.reload({waitUntil:'domcontentloaded'})
   await expect(btn(p,'설정')).toBeVisible({timeout:60000})
   assert.equal(await upload(p,edition),second)
   assert.deepEqual(await filters(p),initial)
   await go(p,'홈')
   await btn(p,'설정').click()
   await expect(voices(p)).toHaveValue(prev)
   await go(p,'홈')
  }
  assert.deepEqual(calls,[])
  return {edition:edition.id,isolated:true,before,first,onB,second,onA,pending:0,restored:true,reopened:true,noExternalAnswer:calls.length===0,mediaChecks:media.length+1}
 }catch(e){
  for(const p of [b,a]){
   try{
    if(await btn(p,'설정').isVisible()){
     await resetVoice(p,prev)
     if(!media)await go(p,'홈')
     else await restore(p,initial)
     await upload(p,edition)
     step('preferences-restored')
     break
    }
   }catch{}
  }
  throw e
 }
}
