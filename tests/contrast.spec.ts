import {test,expect,type Page} from '@playwright/test'
import {button,seed,wrong} from './studySetup'

// Measure the colors actually applied to enabled controls and readable text.
// Transparent cards are composited over their parents. Sample each gradient
// stop on the home banner, including the translucent label above its title.
async function checkPalette(page:Page,screen:string){
 const issues=await page.evaluate(()=>{
  const paint=(css:string)=>css.match(/[\d.]+/g)!.map(Number)
  const mix=(front:number[],back:number[],opacity=1)=>{
   const alpha=(front[3]??1)*opacity
   return back.slice(0,3).map((n,i)=>n+(front[i]-n)*alpha)
  }
  const light=(rgb:number[])=>rgb.slice(0,3).reduce((sum,c,i)=>{
   const v=c/255
   return sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  },0)
  const errors=new Set<string>()
  let checked=0
  function check(node:Element,name:string,ink:number[],paper:number[],minimum=4.5,opacity=1){
   const a=light(mix(ink,paper,opacity)),b=light(paper)
   const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
   checked++
   if(ratio<minimum)errors.add([document.documentElement.dataset.theme,node.localName,node.classList.value,name.slice(0,24),ratio.toFixed(2)].join(' '))
  }
  function walk(el:Element,behind:number[][]){
   const css=getComputedStyle(el)
   if(el.matches(':disabled,[hidden],.visually-hidden')||css.display==='none'||css.visibility==='hidden'||css.opacity==='0')return
   const gradient=css.backgroundImage.match(/rgba?\([^)]+\)/g)
   const fills=gradient?.map(paint)??[paint(css.backgroundColor)]
   const surfaces=fills.every(c=>c[3]===undefined||c[3]===1)?fills:behind.flatMap(bg=>fills.map(f=>mix(f,bg)))
   const label=Array.from(el.childNodes).filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join('').trim()
   const visible=el.getClientRects().length>0
   if(visible)for(const bg of surfaces){
    if(label||el.matches('select,input:not([type=checkbox],[type=radio],[type=range]),textarea'))check(el,label||'field',paint(css.color),bg)
    if(el.matches('[placeholder]:placeholder-shown')){
     const hint=getComputedStyle(el,'::placeholder')
     check(el,'placeholder',paint(hint.color),bg,4.5,Number(hint.opacity))
    }
    if(el.matches('.speak,.indicator:has(svg)'))check(el,'icon',paint(css.color),bg,3)
    if(el.matches('.toggle input'))check(el,'knob',paint(getComputedStyle(el,'::after').backgroundColor),bg,3)
   }
   for(const child of el.children)walk(child,surfaces)
  }
  walk(document.documentElement,[[255,255,255]])
  return {failures:[...errors],checked}
 })
 expect.soft(issues.checked,screen).toBeGreaterThan(3)
 expect.soft(issues.failures,screen).toEqual([])
}

for(const mode of ['light','dark'] as const)test('A08, U08 — mobile flow uses legible text, fields and listening controls in '+mode+' mode',async({page})=>{
 const id=await seed(page,'dictate')
 await page.addStyleTag({content:'*{transition:none!important;animation:none!important}'})
 const open=async(hash:string,selector:string)=>{
  await page.evaluate(route=>{location.hash=route},hash)
  await expect(page.locator(selector).first()).toBeVisible()
 }
 await open('settings','.theme-picker')
 await button(page,mode==='dark'?'다크':'라이트').click()
 await expect(page.locator('html')).toHaveAttribute('data-theme',mode)
 await checkPalette(page,'settings')
 for(const [route,target] of [['home','.hero'],['learn','.level-sample'],['words','.search'],['stats','.metrics']]){
  await open(route,target)
  await checkPalette(page,route)
 }
 await open('study/'+id,'.speak')
 await checkPalette(page,'dictation')
 await page.getByLabel('내 답').fill(wrong)
 await button(page,'확인').click()
 await expect(page.locator('.result-label')).toHaveClass(/incorrect/)
 await checkPalette(page,'correction')
 await button(page,'자세한 해설').click()
 await expect(page.locator('.explain-body')).toBeVisible()
 await checkPalette(page,'explanation')
 await button(page,'해설 닫기').click()
 await expect(button(page,'자세한 해설')).toBeFocused()
 await button(page,'학습 나가기').click()
 await button(page,'저장하고 나가기').click()
 await page.getByRole('link',{name:'복습',exact:true}).click()
 await button(page,'오답노트').click()
 await expect(page.locator('.entry-main')).toContainText('I like coffee.')
 await checkPalette(page,'mistakes')
})
