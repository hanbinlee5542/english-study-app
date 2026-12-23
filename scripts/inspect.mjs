import { chromium } from '@playwright/test'
import {mkdir} from 'node:fs/promises'
await mkdir('.local',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const route=process.argv[2]??'home'
const page=await browser.newPage({locale:'ko-KR',timezoneId:'Asia/Seoul'})
page.on('pageerror',e=>console.error(e))
page.on('console',c=>{if(['error','warning'].includes(c.type())) console.log(c.text())})
await page.goto('http://localhost:3000/#'+route,{waitUntil:'networkidle'})
if(route.split('/')[0]==='artwork'){
  await page.evaluate(async()=>{await import('/scripts/gallery.tsx')})
  await page.locator('figure').first().waitFor()
}
await page.evaluate(()=>document.fonts.ready)
for (const width of (process.argv.length>3?process.argv.slice(3).map(Number):[1440,390,320,1024])){
 await page.setViewportSize({width,height:width>1000?900:844})
 await page.screenshot({path:'.local/'+route.replaceAll('/','-')+width+'.png',fullPage:true,animations:'disabled'})
 console.log(width,await page.evaluate(()=>({w:document.body.scrollWidth,h:document.body.scrollHeight})))
}
await browser.close()
