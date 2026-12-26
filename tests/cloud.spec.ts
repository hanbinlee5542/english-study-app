import {test,expect,type Page} from '@playwright/test'
import {setPhoneOffline} from './offline'
import {readFile,writeFile,unlink,mkdir} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {initialProfile,emptyMeta,type Profile} from '../src/domain/model'
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const user={id:'00000000-0000-4000-8000-000000000001',email:'sample@dayling-test.invalid',app_metadata:{provider:'email'},user_metadata:{},aud:'authenticated'}
const session={access_token:'test-token',refresh_token:'test-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user}
const recipient={...user,id:'00000000-0000-4000-8000-000000000002',email:'recipient@dayling-test.invalid'}
function mockCloud(account=user){
 let revision=0
 const documents:Record<string,unknown>={}
 return async (page:Page)=>{
  await page.route('https://dayling-test.invalid/**',async route=>{
   const url=new URL(route.request().url())
   const fulfill=(body:unknown)=>route.fulfill({json:body,headers:{'access-control-allow-origin':'*'}})
   if(url.pathname.endsWith('/verify'))return fulfill({...session,user:account})
   if(url.pathname.endsWith('/token')&&url.searchParams.get('grant_type')==='pkce'){
    expect(route.request().postDataJSON().code_verifier.length).toBeGreaterThanOrEqual(43)
    return fulfill({...session,user:account})
   }
   if(url.pathname.endsWith('/user'))return fulfill(account)
   if(url.pathname.endsWith('/otp')||url.pathname.endsWith('/logout'))return fulfill({})
   if(/\/dayling_exchange(?:_page)?$/.test(url.pathname)){
    const request=route.request().postDataJSON()
    expect(request.expected_owner).toBe(account.id)
    if(request.expected!==revision){
     if(!url.pathname.endsWith('_page'))return fulfill({revision,accepted:false,documents})
     const keys=Object.keys(documents).sort().filter(k=>!request.after_key||k>request.after_key)
     const part=keys.slice(0,256)
     const subset=Object.fromEntries(part.map(k=>[k,documents[k]]))
     return fulfill({revision,accepted:false,documents:subset,next_key:keys.length>part.length?part.at(-1):null})
    }
    if(Object.keys(request.patch).length){
     Object.assign(documents,request.patch)
     revision++
    }
    return fulfill({accepted:true,revision,documents:{}})
   }
   return route.abort()
  })
 }
}
async function signin(page:Page,account=user){
 await button(page,'설정').click()
 await button(page,'이메일로 로그인').click()
 await page.getByLabel('이메일',{exact:true}).fill(account.email)
 await button(page,'로그인 메일 받기').click()
 await page.getByLabel('인증 코드',{exact:true}).fill('123456')
 await button(page,'로그인').click()
}
test('D02–04 consent, isolated guest, two phones, offline recovery and logout', {tag:'@phone-offline'},async({page,browser})=>{
 test.setTimeout(60000)
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await button(page,'단어장에 저장').click()
 await signin(page)
 await button(page,'계정에 합치기').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 const second=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 await install(second)
 await second.goto('/')
 await signin(second)
 await expect(second.getByText(/미전송 0건/)).toBeVisible()
 await second.getByRole('link',{name:'단어장'}).click()
 await expect(second.locator('.entry-main')).toHaveCount(1)
 await setPhoneOffline(second.context(),true)
 await second.locator('.entry-main').click()
 await second.getByRole('button',{name:/폴더 · 메모 편집/}).click()
 await second.getByLabel('개인 메모').fill('offline draft')
 await second.getByRole('dialog').getByRole('button',{name:'단어장에 저장',exact:true}).last().click()
 await button(second,'설정').click()
 await expect(second.getByText(/오프라인 ·/)).toBeVisible()
 await setPhoneOffline(second.context(),false)
 await expect(second.getByText(/미전송 0건/)).toBeVisible()
 await button(page,'지금 동기화').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByRole('link',{name:'단어장'}).click()
 await page.locator('.entry-main').click()
 await expect(page.getByText('offline draft')).toBeVisible()
 await button(page,'닫기').click()
 await button(page,'카드').click()
 await page.locator('.flash').click()
 await expect(page.locator('.flash')).toContainText('영어 보기')
 await button(page,'단어장으로').click()
 await button(page,'연속 듣기').click()
 await expect(page.locator('.flash')).toBeVisible()
 await button(page,'단어장으로').click()
 const listCache=()=>page.evaluate(()=>['playlist','last-playing','cards-list','cards-progress'].filter(key=>sessionStorage.getItem(key)!==null))
 expect(await listCache()).toEqual(['playlist','cards-list','cards-progress'])
 await button(page,'설정').click()
 await button(page,'로그아웃').click()
 await page.getByRole('dialog').getByRole('button',{name:'로그아웃'}).click()
 await expect(button(page,'이메일로 로그인')).toBeVisible()
 expect(await listCache()).toEqual([])
 await page.getByRole('link',{name:'단어장'}).click()
 await page.locator('.entry-main').click()
 await expect(page.getByText('offline draft')).not.toBeVisible()
 await second.close()
})
test('D02 opens a magic link in the initiating browser and removes the code from the address bar',async({page})=>{
 const install=mockCloud()
 await install(page)
 await page.goto('/#settings')
 await button(page,'이메일로 로그인').click()
 await page.getByLabel('이메일',{exact:true}).fill(user.email)
 await button(page,'로그인 메일 받기').click()
 await page.getByLabel('인증 코드',{exact:true}).waitFor()
 await page.goto('/?code=test-authorization-code')
 await expect(page).toHaveURL(/\/#settings\/account$/)
 await expect(page.getByText(user.email,{exact:true}).first()).toBeVisible()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
})

for(const success of [true,false]){
 test('D02 — a delayed link opens the guest once and '+(success?'asks before copying new records':'offers a fresh login after rejection'),async({page})=>{
  await mockCloud()(page)
  await page.goto('/#settings')
  await button(page,'이메일로 로그인').click()
  await page.getByLabel('이메일',{exact:true}).fill(user.email)
  await button(page,'로그인 메일 받기').click()
  await page.getByLabel('인증 코드',{exact:true}).waitFor()
  let release!:()=>void,calls=0
  const held=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/auth/v1/token**',async route=>{
   calls++
   await held
   if(success)return route.fallback()
   await route.fulfill({status:400,json:{error:'invalid_grant',error_description:'expired link'},headers:{'access-control-allow-origin':'*'}})
  })
  try{
   await page.goto('/?code=delayed-authorization-code',{waitUntil:'domcontentloaded'})
   await expect(page.getByText(/로그인 확인이 늦어져/)).toBeVisible({timeout:7000})
   await expect(page).toHaveURL(/\/#settings\/account$/)
   await expect(button(page,'이메일로 로그인')).toHaveCount(0)
   if(success){
    await page.getByRole('link',{name:'홈',exact:true}).click()
    await button(page,'단어장에 저장').click()
    await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
   }
  }finally{release()}
  if(success){
   await button(page,'게스트 기록을 따로 유지').click()
   await expect(page.getByText(/미전송 0건/)).toBeVisible()
   await page.getByRole('link',{name:'단어장',exact:true}).click()
   await expect(page.locator('.entry-main')).toHaveCount(0)
  }else{
   await expect(page.getByText(/로그인 링크를 확인하지/)).toBeVisible()
   await expect(button(page,'이메일로 로그인')).toBeVisible()
  }
  expect(calls).toBe(1)
 })
}

test('D02 — cancelling a slow mail request does not open a stale verification form',async({page})=>{
 await mockCloud()(page)
 let release!:()=>void
 const held=new Promise<void>(resolve=>{release=resolve})
 await page.route('**/auth/v1/otp**',async route=>{await held;await route.fallback()})
 await page.goto('/#settings')
 await button(page,'이메일로 로그인').click()
 await page.getByLabel('이메일',{exact:true}).fill(user.email)
 try{
  const started=page.waitForRequest('**/auth/v1/otp**')
  await button(page,'로그인 메일 받기').click()
  await started
  await button(page,'취소').click()
  await expect(button(page,'이메일로 로그인')).toBeDisabled()
 }finally{release()}
 await button(page,'이메일로 로그인').click()
 await expect(page.getByLabel('이메일',{exact:true})).toBeEditable()
 await expect(button(page,'로그인 메일 받기')).toBeVisible()
 await expect(page.getByLabel('인증 코드',{exact:true})).toHaveCount(0)
})

test('D02 a link opened outside the original browser cannot change the active profile',async({page})=>{
 await mockCloud()(page)
 await page.goto('/?code=another-browser')
 await expect(page).toHaveURL(/\/#settings\/account$/)
 await expect(page.getByRole('alert')).toContainText('다른 브라우저')
 await expect(button(page,'이메일로 로그인')).toBeVisible()
})
test('D05 — account backup merge is explicit, restores personal content and preserves existing preferences',async({page,browser})=>{
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await signin(page)
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByLabel('표시 이름').fill('기존 계정')
 await button(page,'이름 저장').click()
 const source=initialProfile()
 source.prefs.name='백업 이름'
 const id='user-new'
 source.meta[id]={...emptyMeta(),updated:2,saved:true,memo:'Private backup note',custom:{id,en:'Riverside walk',ko:'강변 산책',topic:'내 자료',level:2,grade:1}}
 const upload=()=>page.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))})
 await upload()
 const prompt=page.getByRole('dialog')
 await expect(prompt).toContainText(user.email)
 await expect(prompt).toContainText('개인 메모')
 await button(page,'취소').click()
 await button(page,'지금 동기화').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByRole('link',{name:'단어장'}).click()
 await expect(page.locator('.entry-main')).toHaveCount(0)
 await button(page,'설정').click()
 await upload()
 await button(page,'계정에 합치기').click()
 await expect(button(page,'학습 시작하기')).toBeVisible()
 await button(page,'설정').click()
 await expect(page.getByLabel('표시 이름')).toHaveValue('기존 계정')
 await button(page,'지금 동기화').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 const second=await browser.newPage()
 await install(second)
 await second.goto('/')
 await signin(second)
 await expect(second.getByLabel('표시 이름')).toHaveValue('기존 계정')
 await second.getByRole('link',{name:'단어장'}).click()
 await expect(second.locator('.entry-main')).toHaveCount(1)
 await second.locator('.entry-main').click()
 await expect(second.getByText('Private backup note')).toBeVisible()
 await second.close()
})
test('D04, D06 — a large notebook resumes after a failed batch and reload, with no repeated confirmed entries',async({page,browser})=>{
 test.setTimeout(60000)
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await signin(page)
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 const source=initialProfile()
 const count=420
 for(let i=0;i<count;i++){
  const id='user-phrase-'+i
  source.meta[id]={...emptyMeta(),updated:2,saved:true,memo:'예문'.repeat(520),
   custom:{id,en:'Example number '+i,ko:'예시 '+i,topic:'내 자료',level:2,grade:2}}
 }
 const acknowledged:string[]=[]
 let release!:()=>void,refused=false
 const gate=new Promise<void>(resolve=>{release=resolve})
 await page.route('**/rest/v1/rpc/dayling_exchange_page',async route=>{
  const {patch}=route.request().postDataJSON()
  const keys=Object.keys(patch).filter(k=>k.startsWith('meta/'))
  if(!keys.length)return route.fallback()
  expect(Buffer.byteLength(JSON.stringify(patch))).toBeLessThanOrEqual(512*1024)
  if(acknowledged.length&&!refused){
   refused=true
   await gate
   return route.fulfill({status:413,json:{message:'batch rejected'}})
  }
  acknowledged.push(...keys)
  return route.fallback()
 })
 await page.locator('input[type=file]').setInputFiles({name:'notes.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))})
 await button(page,'계정에 합치기').click()
 try{
  await expect(button(page,'학습 시작하기')).toBeVisible()
  await button(page,'설정').click()
  await expect.poll(()=>refused,{timeout:10000}).toBe(true)
  await expect(page.getByText('동기화 중 · '+acknowledged.length+' / '+count+'건',{exact:false})).toBeVisible()
 }finally{release()}
 const remaining=count-acknowledged.length
 expect(remaining).toBeGreaterThan(0)
 await expect(page.getByText(/동기화 보류 · 기기에 저장됨/)).toContainText('미전송 '+remaining+'건')
 const backup=async(p:Page):Promise<Profile>=>{
  const download=p.waitForEvent('download')
  await p.getByRole('button',{name:/전체 기록 백업/}).click()
  return JSON.parse(await readFile(await (await download).path(),'utf8'))
 }
 expect((await backup(page)).meta).toEqual(source.meta)
 await page.reload()
 await expect(page.getByText(/미전송 0건/)).toBeVisible({timeout:15000})
 expect(acknowledged).toHaveLength(count)
 expect(new Set(acknowledged).size).toBe(count)
 const other=await browser.newPage()
 try{
  await install(other)
  let resume!:()=>void
  const paused=new Promise<void>(resolve=>{resume=resolve})
  await other.route('**/rest/v1/rpc/dayling_exchange_page',async route=>{
   const request=route.request().postDataJSON()
   if(request.after_key){
    expect(request.patch).toEqual({})
    await paused
   }
   await route.fallback()
  })
  await other.goto('/')
  await signin(other)
  try{
   await expect(other.getByText(/기록 받는 중 · 256건/)).toBeVisible({timeout:12000})
   expect((await backup(other)).meta).toEqual({})
  }finally{resume()}
  await expect(other.getByText(/미전송 0건/)).toBeVisible({timeout:15000})
  expect((await backup(other)).meta).toEqual(source.meta)
 }finally{await other.close()}
})

test('D03 — only a missing function falls back to the original exchange',async({page})=>{
 await mockCloud()(page)
 let modern=0,previous=0
 await page.route('**/rest/v1/rpc/dayling_exchange_page',async route=>{
  modern++
  await route.fulfill({status:404,json:{code:'PGRST202',message:'could not find the function'}})
 })
 await page.route('**/rest/v1/rpc/dayling_exchange',async route=>{
  previous++
  await route.fallback()
 })
 await page.goto('/')
 await signin(page)
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByLabel('표시 이름').fill('이전 버전')
 await button(page,'이름 저장').click()
 await button(page,'지금 동기화').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 expect(modern).toBe(1)
 expect(previous).toBeGreaterThanOrEqual(2)
})

test('A06 — copy only learning content to a different account, preserve independent edits and history',async({page,browser})=>{
 // Two independent profiles, two full reloads and two round trips to the mock.
 test.setTimeout(60000)
 const {readFile}=await import('node:fs/promises')
 const {question}=await import('../src/domain/plan')
 const {begin,setSession,submit,edit,finish}=await import('../src/domain/session')
 const {parseCSV}=await import('../src/storage/sheet')
 const sender=mockCloud()
 const peer=mockCloud(recipient)
 const source=initialProfile()
 const id='user-copied'
 const item={id,en:'Evening sketch',ko:'저녁 스케치',example:'I finished my evening sketch.',topic:'내 자료',level:2,grade:1}
 source.meta[id]={...emptyMeta(),saved:true,updated:Date.now(),folder:'그림 동호회',memo:'오늘은 공원에서',tags:['내 스케치'],favorite:true,custom:item}
 const q=question(item,'spelling',[item])
 const s=begin('오답 기록용',[q])
 const profile=finish(submit(edit(setSession(source,s),s.id,{draft:'evening sketsh'}),s.id,q.id,item),s.id)
 await sender(page)
 await page.goto('/')
 await signin(page)
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.locator('input[type=file]').setInputFiles({name:'saved.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(profile))})
 await button(page,'계정에 합치기').click()
 await expect(button(page,'학습 시작하기')).toBeVisible()
 await page.getByRole('link',{name:'단어장'}).click()
 await button(page,'공유').click()
 const waiting=page.waitForEvent('download')
 await button(page,'CSV').click()
 const file=await readFile(await (await waiting).path())
 expect(parseCSV(file.toString('utf8'))).toEqual([['영어','뜻','예문'],[item.en,item.ko,item.example]])
 await button(page,'닫기').click()
 const other=await browser.newPage()
 await peer(other)
 await other.goto('/')
 await signin(other,recipient)
 await expect(other.getByText(recipient.email,{exact:true}).first()).toBeVisible()
 await other.getByRole('link',{name:'단어장'}).click()
 await expect(other.locator('.entry-main')).toHaveCount(0)
 await button(other,'표현 추가').click()
 await button(other,'파일').click()
 await other.locator('input[type=file]').setInputFiles({name:'shared.csv',mimeType:'text/csv',buffer:file})
 await button(other,'1개 저장하기').click()
 await other.locator('.entry-main').click()
 const detail=other.getByRole('dialog')
 await expect(detail).toContainText('0회 · 정답률 기록 없음')
 await expect(detail).not.toContainText(/오늘은 공원에서|그림 동호회|내 스케치|sketsh/)
 await detail.getByRole('button',{name:/폴더 · 메모 편집/}).click()
 await detail.getByLabel('뜻 또는 해석').fill('저녁에 그린 그림')
 await detail.getByLabel('개인 메모').fill('받은 사본')
 await detail.getByRole('button',{name:'단어장에 저장',exact:true}).last().click()
 await button(other,'설정').click()
 await button(other,'지금 동기화').click()
 await expect(other.getByText(/미전송 0건/)).toBeVisible()
 await other.reload()
 await other.getByRole('link',{name:'단어장'}).click()
 await expect(other.locator('.entry-main')).toContainText('저녁에 그린 그림')
 await other.close()
 await button(page,'설정').click()
 await button(page,'지금 동기화').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.reload()
 await page.getByRole('link',{name:'단어장'}).click()
 await page.locator('.entry-main').click()
 const original=page.getByRole('dialog')
 await expect(original).toContainText('1회 · 0%')
 await expect(original).toContainText('오늘은 공원에서')
 await expect(original).toContainText('저녁 스케치')
 await expect(original).not.toContainText(/받은 사본|저녁에 그린 그림/)
})
test('D02 — logout during another tab’s startup never displays the old account', async ({page, context}) => {
  test.setTimeout(60000)
  const install=mockCloud()
  await install(page)
  await page.goto('/')
  await signin(page)
  await expect(page.getByText(/미전송 0건/)).toBeVisible()
  const other=await context.newPage()
  await install(other)
  let release!:()=>void
  const slow=new Promise<void>(resolve=>{release=resolve})
  await other.route('**/data/lessons.bin',async route=>{
    await slow
    await route.continue().catch(()=>{})
  })
  await other.addInitScript(({id,email})=>{
    const original=IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get=function(key){
      if(this.name==='profiles'&&key===id)sessionStorage.setItem('accountRead','yes')
      return original.call(this,key)
    }
    new MutationObserver(()=>{
      if(document.body?.textContent?.includes(email))sessionStorage.setItem('staleAccount','visible')
    }).observe(document,{subtree:true,childList:true,characterData:true})
  },user)
  await other.goto('/#settings',{waitUntil:'domcontentloaded'})
  await expect.poll(()=>other.evaluate(()=>sessionStorage.getItem('accountRead'))).toBe('yes')
  await expect(other.locator('#startup')).toBeVisible()
  await button(page,'로그아웃').click()
  await page.getByRole('dialog').getByRole('button',{name:'로그아웃'}).click()
  // The account must disappear before the guest's dictionary finishes loading.
  await expect(page.locator('body')).not.toContainText(user.email)
  await expect(button(page,'이메일로 로그인')).toBeVisible({timeout:15000})
  release()
  await expect(other.locator('#startup')).toHaveCount(0,{timeout:15000})
  await expect(button(other,'이메일로 로그인')).toBeVisible({timeout:15000})
  expect(await other.evaluate(()=>sessionStorage.getItem('staleAccount'))).toBeNull()
  await other.close()
})
test('D02 — sign-in during guest startup respects a decision to keep guest notes separate',async({page,context})=>{
  const install=mockCloud()
  await install(page)
  await page.goto('/')
  await button(page,'단어장에 저장').click()
  await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
  const other=await context.newPage()
  await install(other)
  let release!:()=>void
  const slow=new Promise<void>(resolve=>{release=resolve})
  await other.route('**/data/words.bin',async route=>{
    await slow
    await route.continue().catch(()=>{})
  })
  await other.addInitScript(()=>{
    const get=IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get=function(key){
      if(this.name==='profiles'&&key==='guest')sessionStorage.setItem('guestRead','yes')
      return get.call(this,key)
    }
    new MutationObserver(()=>{
      if(document.querySelector('.entry-main'))sessionStorage.setItem('staleBook','visible')
    }).observe(document,{subtree:true,childList:true})
  })
  await other.goto('/#words',{waitUntil:'domcontentloaded'})
  await expect.poll(()=>other.evaluate(()=>sessionStorage.getItem('guestRead'))).toBe('yes')
  await signin(page)
  await button(page,'게스트 기록을 따로 유지').click()
  await expect(page.getByText(/미전송 0건/)).toBeVisible()
  release()
  await expect(other.locator('.profile')).toContainText(user.email)
  await expect(other.locator('.entry-main')).toHaveCount(0)
  expect(await other.evaluate(()=>sessionStorage.getItem('staleBook'))).toBeNull()
  await other.close()
})
test('D02, D06 — local sign-out hides account data when the server cannot confirm revocation',async({page})=>{
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await signin(page)
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await button(page,'단어장에 저장').click()
 await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
 await button(page,'설정').click()
 await page.route('**/auth/v1/logout**',route=>route.fulfill({status:503,json:{message:'offline'}}))
 await button(page,'로그아웃').click()
 await page.getByRole('dialog').getByRole('button',{name:'로그아웃'}).click()
 await expect(button(page,'이메일로 로그인')).toBeVisible({timeout:9000})
 await expect(page.getByText(/이 기기에서 로그아웃했어요/)).toBeVisible()
 await expect(page.locator('body')).not.toContainText(user.email)
 await page.getByRole('link',{name:'단어장'}).click()
 await expect(page.locator('.entry-main')).toHaveCount(0)
 await page.reload()
 await expect(page.locator('.profile')).toContainText('게스트')
 await expect(page.locator('.entry-main')).toHaveCount(0)
 await signin(page)
 await expect(page.locator('.profile')).toContainText(user.email,{timeout:15000})
 await page.getByRole('link',{name:'단어장'}).click()
 await expect(page.locator('.entry-main')).toHaveCount(1)
})
test('D04 — retry after a failed local sync marker read still asks before importing a guest notebook',async({page})=>{
 await mockCloud()(page)
 await page.addInitScript(id=>{
  const get=IDBObjectStore.prototype.get
  IDBObjectStore.prototype.get=function(key){
   if(this.name==='sync'&&key===id&&!sessionStorage.getItem('firstStampFailure')){
    sessionStorage.setItem('firstStampFailure','yes')
    throw new DOMException('briefly unavailable','InvalidStateError')
   }
   return get.call(this,key)
  }
 },user.id)
 await page.goto('/')
 await button(page,'단어장에 저장').click()
 await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
 await signin(page)
 await expect(page.getByText(/동기화 보류 · 기기에 저장됨/)).toBeVisible()
 await button(page,'지금 동기화').click()
 await button(page,'게스트 기록을 따로 유지').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByRole('link',{name:'단어장'}).click()
 await expect(page.locator('.entry-main')).toHaveCount(0)
})

test('D02 — open account tabs return to guest on local logout even without BroadcastChannel',async({page,context})=>{
 await context.addInitScript(()=>{Object.defineProperty(window,'BroadcastChannel',{value:undefined})})
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await signin(page)
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 const other=await context.newPage()
 await install(other)
 await other.goto('/#settings')
 await expect(other.getByText(/미전송 0건/)).toBeVisible()
 await expect(other.locator('.profile')).toContainText(user.email)
 await button(page,'로그아웃').click()
 await page.getByRole('dialog').getByRole('button',{name:'로그아웃'}).click()
 // Both tabs reload the course after sign-out. Check immediately that
 // the old identity vanishes, then wait for each guest screen to finish.
 await Promise.all([page,other].map(async tab=>{
  await expect(tab.locator('body')).not.toContainText(user.email)
  await expect(button(tab,'이메일로 로그인')).toBeVisible({timeout:15000})
  await expect(tab.locator('body')).not.toContainText(user.email)
  await expect(button(tab,'로그아웃')).toHaveCount(0)
 }))
 await other.close()
})
test('D05 — confirm the signed-in address before deleting, preserve guest data on rejection and on completion',async({page})=>{
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await button(page,'단어장에 저장').click()
 await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
 await signin(page)
 await button(page,'게스트 기록을 따로 유지').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await button(page,'단어장에 저장').click()
 await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
 await button(page,'설정').click()
 let calls=0,finish!:()=>void
 const gate=new Promise<void>(resolve=>{finish=resolve})
 await page.route('**/rest/v1/rpc/dayling_delete_account',async route=>{
  expect(route.request().postDataJSON()).toEqual({expected_owner:user.id})
  calls++
  if(calls===1)return route.fulfill({status:403,json:{message:'not authorized'}})
  await gate
  return route.fulfill({json:{}})
 })
 const dialog=page.getByRole('dialog',{name:'계정을 삭제할까요?'})
 const email=dialog.getByLabel('이메일을 입력해 확인하세요')
 const confirm=button(page,'계정과 학습 기록 영구 삭제')
 await button(page,'계정 삭제').click()
 await email.fill(recipient.email)
 await expect(confirm).toBeDisabled()
 await button(page,'취소').click()
 expect(calls).toBe(0)
 await button(page,'계정 삭제').click()
 await expect(email).toHaveValue('')
 await email.fill(user.email)
 await confirm.click()
 await expect(dialog.getByRole('alert')).toBeVisible()
 await expect(page.locator('.profile')).toContainText(user.email)
 await expect(confirm).toBeEnabled()
 await confirm.click()
 try{
  await expect.poll(()=>calls).toBe(2)
  await expect(button(page,'취소')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
 }finally{finish()}
 await expect(button(page,'이메일로 로그인')).toBeVisible()
 const remaining=await page.evaluate(id=>new Promise<unknown>((resolve,reject)=>{
  const open=indexedDB.open('dayling')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const tx=open.result.transaction(['profiles','sync'])
   const items=tx.objectStore('profiles').getAllKeys()
   const keys=tx.objectStore('sync').getAllKeys()
   tx.oncomplete=()=>{
    open.result.close()
    resolve({account:items.result.filter(k=>k===id||Array.isArray(k)&&k[0]===id).length,
      guest:items.result.some(k=>Array.isArray(k)&&k[0]==='guest'),
      stamp:keys.result.some(k=>k===id||k==='cloud/'+id||k==='dayling.reminder.'+id)})
   }
   tx.onabort=()=>reject(tx.error)
  }
 }),user.id)
 expect(remaining).toEqual({account:0,guest:true,stamp:false})
 await page.getByRole('link',{name:'단어장'}).click()
 await expect(page.locator('.entry-main')).toHaveCount(1)
 expect(calls).toBe(2)
})
test('D05 — recover a failed local erase after server confirmation without deleting twice or touching the guest',async({page})=>{
 test.setTimeout(45000)
 await mockCloud()(page)
 let calls=0
 await page.route('**/rest/v1/rpc/dayling_delete_account',async route=>{
  calls++
  await route.fulfill({json:{}})
 })
 await page.addInitScript(id=>{
  const drop=IDBObjectStore.prototype.delete
  IDBObjectStore.prototype.delete=function(key){
   if(this.name==='profiles'&&key===id&&sessionStorage.getItem('simulate-storage-failure')){
    throw new DOMException('Storage blocked','QuotaExceededError')
   }
   return drop.call(this,key)
  }
 },user.id)
 await page.goto('/')
 await button(page,'단어장에 저장').click()
 await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
 await signin(page)
 await button(page,'게스트 기록을 따로 유지').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByLabel('표시 이름').fill('삭제 대상 계정')
 await button(page,'이름 저장').click()
 await expect(page.locator('.profile')).toContainText('삭제 대상 계정')
 await page.evaluate(()=>sessionStorage.setItem('simulate-storage-failure','1'))
 await button(page,'계정 삭제').click()
 await page.getByLabel('이메일을 입력해 확인하세요').fill(user.email)
 await button(page,'계정과 학습 기록 영구 삭제').click()
 const retry=button(page,'남은 기기 사본 지우기')
 await expect(retry).toBeVisible({timeout:12000})
 await expect(page.locator('body')).not.toContainText(user.email)
 await expect(page.locator('body')).not.toContainText('삭제 대상 계정')
 await retry.click()
 await expect(page.getByText(/기기 저장소를 확인한 뒤/)).toBeVisible()
 // A late restoration of the revoked session must not reopen the old profile.
 await page.evaluate(value=>localStorage.setItem('dayling.session.dayling-test.invalid',JSON.stringify(value)),session)
 await page.reload()
 await expect(retry).toBeVisible()
 await expect(page.locator('body')).not.toContainText(user.email)
 await expect(page.locator('body')).not.toContainText('삭제 대상 계정')
 await page.evaluate(()=>sessionStorage.removeItem('simulate-storage-failure'))
 await retry.click()
 await expect(page.getByText(/기기 사본을 모두 정리했어요/)).toBeVisible()
 await page.reload()
 await expect(button(page,'이메일로 로그인')).toBeVisible()
 await expect(retry).toHaveCount(0)
 await page.getByRole('link',{name:'단어장',exact:true}).click()
 await expect(page.locator('.entry-main')).toHaveCount(1)
 expect(calls).toBe(1)
})
test('D02, L06 — finishing a refresh does not replace an active guest exercise or copy its draft',async({page})=>{
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await expect(button(page,'학습 시작하기')).toBeVisible()
 let release!:()=>void
 const blocked=new Promise<void>(resolve=>{release=resolve})
 await page.route('**/auth/v1/token**',async route=>{
  await blocked
  await route.fulfill({json:{...session,expires_at:Math.floor(Date.now()/1000)+3600}})
 })
 await page.evaluate(expired=>localStorage.setItem('dayling.session.dayling-test.invalid',JSON.stringify(expired)),{...session,expires_at:Math.floor(Date.now()/1000)-1})
 try{
  await page.reload({waitUntil:'domcontentloaded'})
  await expect(page.getByText(/로그인 확인이 늦어져/)).toBeVisible({timeout:7000})
  await button(page,'학습 시작하기').click()
  await expect(page.locator('.choices button')).toHaveCount(4)
  await page.keyboard.press('1')
  await page.keyboard.press('Enter')
  await expect(page.locator('.result-label')).toBeVisible()
  await page.keyboard.press('Enter')
  await page.getByLabel('내 답').fill('guest draft')
 }finally{release()}
 await expect(button(page,'계정으로 돌아가기')).toBeVisible({timeout:10000})
 await expect(page.getByLabel('내 답')).toHaveValue('guest draft')
 await button(page,'학습 나가기').click()
 await button(page,'저장하고 나가기').click()
 await expect(button(page,'이어서 학습하기')).toBeVisible()
 await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'))})
 await button(page,'설정').click()
 await expect(button(page,'로그인한 계정 열기')).toBeVisible()
 await button(page,'계정으로 돌아가기').click()
 await button(page,'게스트 기록을 따로 유지').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await expect(button(page,'학습 시작하기')).toBeVisible()
 await expect(button(page,'이어서 학습하기')).toHaveCount(0)
 await button(page,'설정').click()
 await button(page,'로그아웃').click()
 await page.getByRole('dialog').getByRole('button',{name:'로그아웃'}).click()
 await expect(button(page,'이메일로 로그인')).toBeVisible()
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await button(page,'이어서 학습하기').click()
 await expect(page.getByLabel('내 답')).toHaveValue('guest draft')
})

test('D02, L06 — signing in and out in a second tab preserves the active guest answer',async({page,context})=>{
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 const other=await context.newPage()
 await install(other)
 await other.goto('/')
 await button(page,'학습 시작하기').click()
 await expect(page.locator('.choices button')).toHaveCount(4)
 await page.keyboard.press('1')
 await page.keyboard.press('Enter')
 await expect(page.locator('.result-label')).toBeVisible()
 await page.keyboard.press('Enter')
 await page.getByLabel('내 답').fill('local answer')
 await signin(other)
 await button(other,'게스트 기록을 따로 유지').click()
 await expect(other.getByText(/미전송 0건/)).toBeVisible()
 await expect(button(page,'계정으로 돌아가기')).toBeVisible()
 await expect(page.getByLabel('내 답')).toHaveValue('local answer')
 await button(other,'로그아웃').click()
 await other.getByRole('dialog').getByRole('button',{name:'로그아웃'}).click()
 await expect(button(other,'이메일로 로그인')).toBeVisible()
 await expect(button(page,'계정으로 돌아가기')).toHaveCount(0)
 await expect(page.getByLabel('내 답')).toHaveValue('local answer')
 await other.close()
})

test('D01, D02 — a delayed refresh opens an isolated guest and returns when the saved session is confirmed',async({page})=>{
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await signin(page)
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByRole('link',{name:'홈',exact:true}).click()
 await button(page,'단어장에 저장').click()
 await expect(page.getByText('단어장에 저장했어요.')).toBeVisible()
 await page.getByRole('link',{name:'단어장'}).click()
 await expect(page.locator('.entry-main')).toHaveCount(1)
 let release!:()=>void
 const blocked=new Promise<void>(resolve=>{release=resolve})
 await page.route('**/auth/v1/token**',async route=>{
  await blocked
  await route.fulfill({json:{...session,expires_at:Math.floor(Date.now()/1000)+3600}})
 })
 await page.evaluate(expired=>localStorage.setItem('dayling.session.dayling-test.invalid',JSON.stringify(expired)),{...session,expires_at:Math.floor(Date.now()/1000)-1})
 try{
  await page.reload({waitUntil:'domcontentloaded'})
  await expect(page.locator('.profile')).toContainText('게스트',{timeout:7000})
  await expect(page.getByText(/로그인 확인이 늦어져/)).toBeVisible()
  await expect(page.locator('.entry-main')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(user.email)
 }finally{release()}
 await expect(page.locator('.profile')).toContainText(user.email,{timeout:12000})
 await expect(page.getByText(/로그인 확인이 늦어져/)).toHaveCount(0)
 await page.getByRole('link',{name:'단어장'}).click()
 await expect(page.locator('.entry-main')).toHaveCount(1)
})

test('D03 — two simulated phones answering the same question offline reconnect in reverse order and round-trip without double counting', {tag:'@phone-offline'},async({page,browser})=>{
 test.setTimeout(60000)
 const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const install=mockCloud()
 const goHome=async(p:Page)=>p.getByRole('link',{name:'홈',exact:true}).click()
 const synced=async(p:Page)=>expect(p.getByText(/미전송 0건/)).toBeVisible({timeout:10000})
 const leave=async(p:Page)=>{
  await button(p,'학습 나가기').click()
  await button(p,'저장하고 나가기').click()
  await expect(button(p,'이어서 학습하기')).toBeVisible()
  if(!await p.evaluate(()=>navigator.onLine)){
   await expect(p.locator('.connection-note')).toContainText(/기기에 저장됨 · 동기화 대기 [1-9]\d*건/)
   await expect(p.locator('.connection-note')).not.toContainText('저장된 문제로 학습할 수 있어요')
  }
  await button(p,'설정').click()
 }
 const backup=async(p:Page):Promise<Profile>=>{
  const f=p.waitForEvent('download')
  await p.getByRole('button',{name:/전체 기록 백업/}).click()
  return JSON.parse(await readFile(await (await f).path(),'utf8'))
 }
 const pull=async(p:Page)=>{
  const response=p.waitForResponse(r=>r.url().endsWith('/dayling_exchange_page')&&r.request().method()==='POST')
  await button(p,'지금 동기화').click()
  await response
  await synced(p)
 }
 try{
  await install(page)
  await page.goto('/')
  await signin(page)
  await synced(page)
  await goHome(page)
  await button(page,'학습 시작하기').click()
  await expect(page.locator('.choices button')).toHaveCount(4)
  await leave(page)
  await synced(page)
  await install(phone)
  await phone.goto('/')
  await signin(phone)
  await synced(phone)
  for(const p of [page,phone]){
   await goHome(p)
   await button(p,'이어서 학습하기').click()
   await expect(p.locator('.choices button')).toHaveCount(4)
   await setPhoneOffline(p.context(),true)
   await expect.poll(()=>p.evaluate(()=>navigator.onLine)).toBe(false)
  }
  expect(await phone.locator('.choices button').allTextContents()).toEqual(await page.locator('.choices button').allTextContents())
  for(const [i,p] of [page,phone].entries()){
   await p.locator('.choices button').nth(i).click()
   await button(p,'확인').click()
   await expect(p.locator('.result-label')).toBeVisible()
   await leave(p)
   await expect(p.getByText(/오프라인 · 기기에 저장됨 · 미전송 [1-9]\d*건/)).toBeVisible()
  }
  const first=Object.values((await backup(page)).attempts)[0]
  const second=Object.values((await backup(phone)).attempts)[0]
  expect(first.qid).toBe(second.qid)
  expect(first.time).toBeLessThan(second.time)
  expect(first.answer).not.toBe(second.answer)
  for(const p of [phone,page]){
   await setPhoneOffline(p.context(),false)
   await synced(p)
  }
  for(const p of [phone,page,phone]){
   await pull(p)
   const saved=await backup(p)
   expect(saved.attempts).toEqual({[first.id]:first,[second.id]:second})
   expect(Object.values(saved.sessions)).toMatchObject([{submitted:first.id}])
  }
  for(const p of [page,phone]){
   await goHome(p)
   await expect(p.getByText('1문제',{exact:true})).toBeVisible()
  }
 }finally{
  await setPhoneOffline(page.context(),false)
  await phone.close()
 }
})
test('D02 development server keeps the operator workspace private',async({request})=>{
 await mkdir('.local',{recursive:true})
 const file='.local/test-visibility-'+randomUUID()+'.txt'
 const sample='local-only-'+randomUUID()
 await writeFile(file,sample,{flag:'wx'})
 try{
  const response=await request.get('/'+file)
  expect([403,404]).toContain(response.status())
  expect(await response.text()).not.toContain(sample)
  expect((await request.get('/')).status()).toBe(200)
 }finally{await unlink(file)}
})
