// Public screens only. Keep emulated phones separate from device evidence.
import {candidate} from './beta-candidate.mjs'
import {resolve} from 'node:path'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const c=candidate()
process.env.PLAYWRIGHT_BROWSERS_PATH??=resolve('.local/playwright')
const {chromium,webkit,devices}=await import('@playwright/test')
const publicPaths=Object.keys(c.source.digests).filter(f=>f!=='sw.js'&&!f.startsWith('restricted/')).map(f=>f==='index.html'?'/':'/'+f).sort()
const results=[]
for(const [kind,engine,options,device] of [['pc',chromium,{channel:'chrome'},{}],['ios-sim',webkit,{},devices['iPhone 15']],['android-sim',chromium,{channel:'chrome'},devices['Pixel 7']]]){
 const browser=await engine.launch({headless:true,...options})
 try{
  for(const site of ['check','beta']){
   const origin='https://'+site+'.dayling-study.workers.dev'
   const context=await browser.newContext({locale:'ko-KR',...device})
   const page=await context.newPage()
   const errors=[],other=[]
   page.on('request',req=>{if(req.method()!=='GET'||new URL(req.url()).origin!==origin)other.push(req.method())})
   page.on('pageerror',error=>errors.push(error.name))
   const response=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:30000})
   assert.equal(response.status(),200)
   await page.getByRole('heading',{name:'초대받은 이메일로 시작해요'}).waitFor({timeout:15000})
   assert.equal(await page.getByLabel('이메일',{exact:true}).count(),1)
   assert.equal(await page.getByText(site==='check'?'기기 시험용':'초대 전용',{exact:true}).count(),1)
   await page.locator('summary').click()
   await page.getByText('로그인 전에 추가한 뒤',{exact:false}).waitFor({timeout:5000})
   await page.waitForFunction(()=>!!navigator.serviceWorker?.controller,null,{timeout:35000})
   const facts=await page.evaluate(async()=>{
    const names=await caches.keys()
    const paths=await Promise.all(names.map(async name=>(await(await caches.open(name)).keys()).map(r=>new URL(r.url).pathname)))
    return {cacheNames:names.length,paths:paths.flat().sort(),secure:isSecureContext,overflow:document.body.scrollWidth>innerWidth+1}
   })
   assert.equal(facts.cacheNames,1)
   assert.deepEqual(facts.paths,publicPaths)
   assert.ok(facts.secure&&!facts.overflow)
   await page.screenshot({path:c.folder+'/login-'+site+'-'+kind+'.png',fullPage:true})
   const mobile=device.isMobile===true&&device.hasTouch===true
   assert.equal(mobile,kind!=='pc')
   if(mobile)await context.setOffline(true)
   await page.reload({waitUntil:'domcontentloaded',timeout:13000})
   await page.getByRole('heading',{name:'초대받은 이메일로 시작해요'}).waitFor({timeout:10000})
   assert.equal(await page.locator('input[type="email"]').inputValue(),'')
   assert.equal(await page.getByRole('heading',{name:/초대 관리|운영자 화면/}).count(),0)
   assert.deepEqual(other,[])
   assert.deepEqual(errors,[])
   const result={candidate:c.localid,at:new Date().toISOString(),site,kind,version:browser.version(),online:true,...(mobile?{offline:true}:{}),publicCache:facts.paths.length,submissions:0,errors:0}
   console.log(JSON.stringify(result))
   results.push(result)
   await context.close()
  }
 }finally{await browser.close()}
}
writeFileSync(c.folder+'/login-browser.json',JSON.stringify(results,null,2))
