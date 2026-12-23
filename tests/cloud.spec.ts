import {test,expect,type Page} from '@playwright/test'
import {initialProfile,emptyMeta} from '../src/domain/model'
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const user={id:'00000000-0000-4000-8000-000000000001',email:'sample@dayling-test.invalid',app_metadata:{provider:'email'},user_metadata:{},aud:'authenticated'}
const session={access_token:'test-token',refresh_token:'test-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user}
function mockCloud(){
 let revision=0
 const documents:Record<string,unknown>={}
 return async (page:Page)=>{
  await page.route('https://dayling-test.invalid/**',async route=>{
   const url=new URL(route.request().url())
   const fulfill=(body:unknown)=>route.fulfill({json:body,headers:{'access-control-allow-origin':'*'}})
   if(url.pathname.endsWith('/verify'))return fulfill(session)
   if(url.pathname.endsWith('/token')&&url.searchParams.get('grant_type')==='pkce'){
    expect(route.request().postDataJSON().code_verifier.length).toBeGreaterThanOrEqual(43)
    return fulfill(session)
   }
   if(url.pathname.endsWith('/user'))return fulfill(user)
   if(url.pathname.endsWith('/otp')||url.pathname.endsWith('/logout'))return fulfill({})
   if(url.pathname.endsWith('/dayling_exchange')){
    const request=route.request().postDataJSON()
    expect(request.expected_owner).toBe(user.id)
    if(request.expected!==revision)return fulfill({revision,accepted:false,documents})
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
async function signin(page:Page){
 await button(page,'설정').click()
 await button(page,'이메일로 로그인').click()
 await page.getByLabel('이메일',{exact:true}).fill(user.email)
 await button(page,'로그인 메일 받기').click()
 await page.getByLabel('인증 코드',{exact:true}).fill('123456')
 await button(page,'로그인').click()
}
test('D02–04 consent, isolated guest, two devices, offline recovery and logout',async({page,browser})=>{
 const install=mockCloud()
 await install(page)
 await page.goto('/')
 await button(page,'단어장에 저장').click()
 await signin(page)
 await button(page,'계정에 합치기').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 const second=await browser.newPage()
 await install(second)
 await second.goto('/')
 await signin(second)
 await expect(second.getByText(/미전송 0건/)).toBeVisible()
 await second.getByRole('link',{name:'단어장'}).click()
 await expect(second.locator('.entry-main')).toHaveCount(1)
 await second.context().setOffline(true)
 await second.locator('.entry-main').click()
 await second.getByRole('button',{name:/폴더 · 메모 편집/}).click()
 await second.getByLabel('개인 메모').fill('offline draft')
 await second.getByRole('dialog').getByRole('button',{name:'단어장에 저장',exact:true}).last().click()
 await button(second,'설정').click()
 await expect(second.getByText(/오프라인 ·/)).toBeVisible()
 await second.context().setOffline(false)
 await expect(second.getByText(/미전송 0건/)).toBeVisible()
 await button(page,'지금 동기화').click()
 await expect(page.getByText(/미전송 0건/)).toBeVisible()
 await page.getByRole('link',{name:'단어장'}).click()
 await page.locator('.entry-main').click()
 await expect(page.getByText('offline draft')).toBeVisible()
 await button(page,'닫기').click()
 await button(page,'설정').click()
 await button(page,'로그아웃').click()
 await page.getByRole('dialog').getByRole('button',{name:'로그아웃'}).click()
 await expect(button(page,'이메일로 로그인')).toBeVisible()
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
