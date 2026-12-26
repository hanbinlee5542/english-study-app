import {spawn} from 'node:child_process'
import {writeFileSync,appendFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {suites} from './beta-eligibility.ts'
import {candidate,writeResult,decision,read} from './beta-candidate.mjs'

const c=candidate()
const selected=process.argv.slice(2)
const commands={validation:'validation',unit:'test',build:'build',gateway:'test:gateway',beta:'test:beta',pc:'e2e',mobile:'test:mobile',cloud:'test:cloud'}
const run=selected.length?selected:suites
const failures=[]
if(run.some(key=>!suites.includes(key)))throw Error('지정한 시험이 없어요.')
const executable=process.env.npm_execpath
if(!executable)throw Error('pnpm run beta:verify 로 실행해 주세요.')
console.log('Candidate',c.localid,c.release.app,'verification',c.verification)
for(const name of run){
 const log=c.folder+'/'+name+'.log'
 const start=new Date().toISOString()
 writeFileSync(log,c.localid+' '+start+' '+name+' '+c.verification+'\n')
 console.log('Start',name,start)
 const args=['run',commands[name]]
 const runner=/\.[cm]?js$/i.test(executable)?[process.execPath,executable]:[executable]
 const env={...process.env,DAYLING_CANDIDATE:'1',NO_COLOR:'1'}
 delete env.FORCE_COLOR
 if(name==='mobile'||name==='beta')env.PLAYWRIGHT_BROWSERS_PATH=resolve('.local/playwright')
 const code=await new Promise((resolve,reject)=>{
  const child=spawn(runner[0],[...runner.slice(1),...args],{windowsHide:true,env,stdio:['ignore','pipe','pipe']})
  child.on('error',reject)
  child.stdout.on('data',chunk=>appendFileSync(log,chunk))
  child.stderr.on('data',chunk=>appendFileSync(log,chunk))
  child.on('close',resolve)
 })
 const now=candidate()
 if(now.localid!==c.localid||now.verification!==c.verification)throw Error('시험 중 후보 또는 검사 계획 변경')
 const output=read(log).replace(/\x1B\[[0-9;]*m/g,'')
 const total=Number(output.match(/Running (\d+) tests using/)?.[1])
 const count=name==='build'?Number(code===0):Number(output.match(total?/^\s+(\d+) passed(?:\s+\(|\s*$)/m:/^\s*Tests\s+(\d+) passed(?:\s+\(|\s*$)/m)?.[1])
 const passed=!code&&code!==null&&count>0&&(!total||count===total)&&!/^\s+\d+ (failed|flaky|skipped)\b/m.test(output)
 if(!passed){
  failures.push(name)
  console.log('Hold',name,code)
  if(name==='build'||name==='validation'||name==='unit')break
  continue
 }
 writeResult(c,name,count,log)
 console.log('Pass',name,count)
}
const result=decision(c)
console.log(JSON.stringify({failed:failures,remaining:result.automatic,external:result.external,phones:result.hardware}))
if(failures.length)process.exitCode=1
