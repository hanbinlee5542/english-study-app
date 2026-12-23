import {test,expect,type Page} from '@playwright/test'
import {AxeBuilder} from '@axe-core/playwright'

async function audit(page:Page,label:string) {
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations===1).map(a=>a.finished.catch(()=>null)))})
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
 const findings=result.violations.map(v=>({
  issue:v.id,description:v.help, count:v.nodes.length,
  examples:v.nodes.slice(0,2).map(n=>[n.target.join(' '),n.failureSummary])
 }))
 expect.soft(findings,label).toEqual([])
}
for (const mobile of [false,true]) test('A08 accessible navigation and practice '+(mobile?'dark mobile':'light desktop'), async({page})=>{
 test.setTimeout(100000)
 if(mobile)await page.setViewportSize({width:375,height:812})
 await page.goto('/')
 await page.locator('.dashboard').waitFor()
 if(mobile){
  await page.goto('/#settings')
  await page.getByRole('button',{name:'다크',exact:true}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
 }
 for(const [route,selector] of [['home','.dashboard'],['learn','.levels'],['review','.review-count'],['words','.tabs'],['stats','.periods'],['settings','.theme-picker']]){
  await page.goto('/#'+route)
  await page.locator('.page-'+route+' '+selector).first().waitFor({timeout:5000})
  await audit(page,route)
 }
 await page.goto('/#home')
 await page.locator('.start').click()
 await page.locator('.choices').waitFor()
 await audit(page,'question')
 await page.keyboard.press('1')
 await page.keyboard.press('Enter')
 await page.locator('.feedback').waitFor()
 await audit(page,'feedback')
})
