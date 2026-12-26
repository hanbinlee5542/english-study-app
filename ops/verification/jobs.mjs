// Each named job expands to fixed commands. Review data never supplies
// a process, command-line switch, regular expression, path or SQL fragment.
import {spawnSync} from 'node:child_process'
import {readFileSync,existsSync,mkdirSync,writeFileSync,renameSync} from 'node:fs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {digest,sortUnique} from './scope.mjs'
const unit=(...names)=>({suite:'unit',files:names.map(n=>'tests/'+n+'.test.ts')})
const ui=(file,pattern,platforms=['pc','mobile'])=>({file,pattern,platforms})
const beta=pattern=>ui('beta.e2e.ts',pattern,['beta'])
const catalog={
 home:ui('journey.spec.ts','A01|A07'),
 start:ui('handset.spec.ts','U01|M01'),
 learn:ui('preferences.spec.ts','L03|L04|L05'),
 diagnosis:ui('journey.spec.ts','L02'),
 study:ui('practice.spec.ts','A09'),
 touch:ui('handset.spec.ts','M0[124568]|U0[2348]'),
 hints:ui('problemTypes.spec.ts','available hints|keeps hint controls'),
 speech:ui('problemTypes.spec.ts','V06|speech'),
 player:ui('player.spec.ts','V01|V02|V04'),
 library:ui('library.spec.ts','C0|S0'),
 review:ui('stats.spec.ts','R06'),
 stats:ui('stats.spec.ts','T02|T03'),
 settings:ui('preferences.spec.ts','settings|goals|navigation'),
 notices:ui('reminders.spec.ts','T02',['pc']),
 entry:beta('T03 T04 guest installation'),
 invites:beta('T02'),
 account:beta('T12'),
 listening:beta('V01 T04'),
 speaking:beta('T06 installed phone'),
 materials:beta('T05'),
 content:unit('content','validation'),
 grading:unit('learning'),
 wordbook:unit('library','organize'),
 tips:unit('hints'),
 voice:unit('media','voice','contextVoice','player'),
 schedule:unit('report'),
 suggest:unit('suggestions','subtopics')
}
export const jobs={}
for(const [name,spec] of Object.entries(catalog)){
 if(spec.suite){jobs[name]=spec;continue}
 for(const suite of spec.platforms)jobs[name+'-'+suite]={suite,file:spec.file,pattern:spec.pattern}
}
function expand(...groups){
 return sortUnique(groups.flatMap(n=>catalog[n].suite?[n]:catalog[n].platforms.map(p=>n+'-'+p)))
}
export const profiles={
 login:expand('entry'),invites:expand('invites'),'cloud-copy':expand('account'),
 home:expand('home','start'),learn:expand('learn','diagnosis','suggest'),
 study:expand('grading','study','touch','hints'),
 hints:expand('tips','hints'),speech:expand('speech','speaking','voice'),
 settings:expand('settings','player','account'),reminders:expand('notices','settings'),
 stats:expand('schedule','stats'),review:expand('schedule','review','study'),
 library:expand('wordbook','library','player'),
 audio:expand('voice','player','listening','hints','speaking'),
 material:expand('content','grading','materials','learn','library','study','player','tips')
}
export function required(areas){
 if(!areas.length||areas.some(a=>!Object.hasOwn(profiles,a)))throw Error('검사 범위 미확정')
 return sortUnique(areas.flatMap(a=>profiles[a]))
}
const cli={unit:'node_modules/vitest/vitest.mjs',pw:'node_modules/@playwright/test/cli.js',build:'node_modules/vite/bin/vite.js'}
export const argsFor=job=>job.suite==='unit'?[cli.unit,'run',...job.files]:
 [cli.pw,'test','--config=playwright.'+(job.suite==='pc'?'':job.suite+'.')+'config.ts',
  job.file.replaceAll('.','\\.')+'$','--grep',job.pattern]
const specs=s=>[...s.specs??[],...(s.suites??[]).flatMap(specs)]
const fileName=f=>(f??'').replaceAll('\\','/').split('/').at(-1)
// The runner's pass count alone cannot tell us if one of the selected
// cases disappeared. Compare individual test names and browser projects.
export function inventory(job,report,list=false){
 const cases=job.suite==='unit'?
  list?report.map(t=>[fileName(t.file),t.name]):
   report.testResults.flatMap(f=>f.assertionResults.map(t=>[fileName(f.name),t.fullName])):
  specs(report).flatMap(s=>s.tests.map(t=>[fileName(s.file),s.title,s.id,t.projectName]))
 if(!cases.length||cases.some(a=>a.some(x=>typeof x!=='string')||!a[0]||!a[1]))throw Error('검사 이름을 확인해 주세요.')
 return {count:cases.length,signature:digest(JSON.stringify(cases.map(x=>JSON.stringify(x)).sort()))}
}
function environment(){
 return {...process.env,PLAYWRIGHT_BROWSERS_PATH:resolve('.local/playwright'),
  DAYLING_CANDIDATE:'1',WRANGLER_SEND_METRICS:'false',
  PLAYWRIGHT_JSON_OUTPUT_FILE:undefined,PLAYWRIGHT_JSON_OUTPUT_DIR:undefined,PLAYWRIGHT_JSON_OUTPUT_NAME:undefined}
}
export function listJob(job){
 const args=job.suite==='unit'?[cli.unit,'list',...job.files,'--json']:[...argsFor(job),'--list','--reporter=json']
 const result=spawnSync(process.execPath,args,{windowsHide:true,encoding:'utf8',maxBuffer:32*1024*1024,
  env:environment(),stdio:['ignore','pipe','inherit']})
 if(result.error||result.status!==0)throw Error('검사 목록을 읽지 못했어요.')
 const selected=JSON.parse(result.stdout)
 if(selected.errors?.length)throw Error('검사 목록에 오류가 있어요.')
 return inventory(job,selected,true)
}
export function parseReport(job,report,expected){
 if(expected){
  const found=inventory(job,report)
  if(found.count!==expected.count||found.signature!==expected.signature)return 0
 }
 if(job.suite==='unit'){
  const records=report.testResults?.flatMap(x=>x.assertionResults??[])??[]
  if(report.success&&report.numTotalTests===records.length&&report.numPassedTests===records.length&&
    report.numFailedTestSuites===0&&records.every(r=>r.status==='passed')&&
    job.files.every(f=>report.testResults.some(t=>t.name.replaceAll('\\','/').endsWith('/'+f)&&t.assertionResults?.length)))
     return records.length
 }else{
  const selected=specs(report),checks=selected.flatMap(s=>s.tests??[]),s=report.stats
  if(!selected.every(o=>o.file?.replaceAll('\\','/').split('/').at(-1)===job.file&&new RegExp(job.pattern).test(o.title)))return 0
  if(s?.unexpected===0&&s.flaky===0&&s.skipped===0&&s.expected===checks.length&&
    report.errors?.length===0&&checks.every(t=>t.status==='expected'&&t.expectedStatus==='passed'&&
    t.results.length===1&&t.results[0].status==='passed')&&
    (job.suite!=='mobile'||['chrome-phone','webkit-phone'].every(p=>checks.some(t=>t.projectName===p))))return checks.length
 }
 return 0
}
function launch(args,env={}){
 const res=spawnSync(process.execPath,args,{windowsHide:true,env:{...environment(),...env},
  stdio:['ignore','inherit','inherit']})
 if(res.error||res.status!==0)throw Error('실행 실패 · '+args[0])
}
export function buildPreview(keys){
 if(keys.some(k=>['pc','mobile'].includes(jobs[k].suite)))launch([cli.build,'build'])
}
// Receipts never share the first-release regression log directory.
export const scopeDir=(folder,id)=>folder+'/focused/'+id
function pathFor(folder,id,key){
 if(!/^[a-f0-9]{64}$/.test(id)||!Object.hasOwn(jobs,key))throw Error('검사 번호 오류')
 return scopeDir(folder,id)+'/'+key
}
export function execute(folder,plan,key){
 const name=pathFor(folder,plan.id,key)
 if(!plan.required.includes(key))throw Error('실행 대상이 달라요.')
 const at=new Date().toISOString(),job=jobs[key],args=argsFor(job)
 mkdirSync(scopeDir(folder,plan.id),{recursive:true})
 const start={at,key,id:plan.id,candidate:plan.candidate,passed:false}
 writeFileSync(name+'.json',JSON.stringify(start))
 start.expected=listJob(job)
 const report=resolve(name+'.'+randomUUID()+'.run')
 args.push('--reporter=json')
 if(job.suite==='unit')args.push('--outputFile='+report)
 launch(args,{PLAYWRIGHT_JSON_OUTPUT_FILE:report})
 const bytes=readFileSync(report),tests=parseReport(job,JSON.parse(bytes),start.expected)
 if(!tests)throw Error('성공한 검사가 없거나 누락된 항목이 있어요. '+key)
 const header=JSON.stringify(start)+'\n'
 writeFileSync(report,Buffer.concat([Buffer.from(header),bytes]))
 renameSync(report,name+'.report')
 writeFileSync(name+'.json',JSON.stringify({...start,tests,hash:digest(readFileSync(name+'.report')),passed:true}))
}
export function receipt(folder,plan,key){
 const name=pathFor(folder,plan.id,key)
 if(!existsSync(name+'.json')&&!existsSync(name+'.report'))return null
 try{
  const data=JSON.parse(readFileSync(name+'.json','utf8'))
  if(data.passed===true&&data.id===plan.id&&data.candidate===plan.candidate&&data.key===key&&
      data.expected?.count===data.tests&&Date.parse(data.at)<=Date.now()){
   const log=readFileSync(name+'.report')
   const header=JSON.stringify({at:data.at,key,id:plan.id,candidate:plan.candidate,passed:false,expected:data.expected})+'\n'
   if(log.subarray(0,header.length).toString()===header&&digest(log)===data.hash&&data.tests>0&&
      data.tests===parseReport(jobs[key],JSON.parse(log.subarray(header.length)),data.expected))
    return {key,tests:data.tests,listed:data.expected.count,hash:data.hash}
  }
 }catch{}
 return false
}
