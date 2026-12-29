import {chromium} from '@playwright/test'
import {check} from './session.mjs'
import {Stop,requireThat} from './vault.mjs'
const authKey='dayling.member'
const options={locale:'ko-KR',timezoneId:'Asia/Seoul',viewport:{width:1320,height:840},acceptDownloads:false}
const launch=headless=>chromium.launch({channel:'chrome',headless,args:['--no-first-run','--disable-save-password-bubble',...(headless?[]:['--window-size=970,875'])]})
const home=p=>p.getByRole('button',{name:'설정',exact:true})
async function guard(c,t,canLogin){
 // No off-origin credential destinations, dictionary lookups, or incidental
 // re-authentication while checking a stored session.
 const refused=[]
 await c.route('**/*',route=>{
  const url=new URL(route.request().url())
  if(url.origin!==check&&url.origin!==t.api||url.pathname==='/api/dictionary'||
     (!canLogin&&(/\/functions\/v1\/|\/api\/(?:request|verify|code)|\/auth\/v1\/(?:otp|verify|token|logout)/.test(url.pathname)))){
   refused.push(true)
   return route.abort()
  }
  return route.continue()
 })
 return refused
}
export async function connect(t,emit){
 const browser=await launch(false)
 try{
  const c=await browser.newContext({...options,viewport:null,serviceWorkers:'block'})
  const refused=await guard(c,t,true)
  const p=await c.newPage()
  await p.goto(check+'/',{waitUntil:'domcontentloaded',timeout:40000})
  await p.getByRole('heading',{name:'초대받은 이메일로 시작해요'}).waitFor({timeout:25000})
  await p.getByText('지정된 시험 계정으로만 로그인할 수 있어요.',{exact:true}).waitFor()
  requireThat(new URL(p.url()).origin===check,'configuration')
  emit({state:'login-window-ready'})
  try{await home(p).waitFor({state:'visible',timeout:10*60*60*1000})}
  catch{throw new Stop('login-not-completed')}
  requireThat(new URL(p.url()).origin===check&&!refused.length,'configuration')
  const encoded=(await c.storageState()).origins.find(x=>x.origin===check)?.localStorage.find(v=>v.name===authKey)
  requireThat(encoded?.value,'reauthentication')
  return JSON.parse(encoded.value)
 }finally{await browser.close()}
}
export async function withClients(t,session,count,work){
 const browser=await launch(true)
 try{
  const all=[]
  for(let i=0;i<count;i++){
   const member={name:authKey,value:JSON.stringify(session)}
   const context=await browser.newContext({...options,serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:check,localStorage:[member]}]}})
   const refused=await guard(context,t,false)
   const page=await context.newPage()
   page.setDefaultTimeout(25000)
   const permission=page.waitForResponse(r=>r.url()===check+'/api/access'&&r.status()===200,{timeout:45000})
   const packet=page.waitForResponse(r=>r.url()===check+'/api/pack/'+t.release.id&&r.status()===200,{timeout:85000})
   await Promise.all([permission,packet,page.goto(check+'/',{waitUntil:'domcontentloaded',timeout:30000}),home(page).waitFor({timeout:90000})])
   requireThat(new URL(page.url()).origin===check&&!refused.length&&await page.getByRole('button',{name:'초대 관리'}).count()===0,'browser-access')
   all.push({page,refused})
  }
  const result=await work(...all.map(x=>x.page))
  requireThat(all.every(x=>x.refused.length===0),'unexpected-request')
  return result
 }catch(e){
  if(e instanceof Stop)throw e
  throw new Stop('browser-incomplete')
 }finally{await browser.close()}
}
