import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {relative,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {checkAssetLimit,checkCounts} from './beta-policy.ts'
import {releaseShape} from '../src/beta/release.ts'
import {manifestId,previousPlan,priorTrialFor} from './beta-previous.ts'
import {suites,phones,realChecks,onlineChecks,evaluate} from './beta-eligibility.ts'

export const hash=x=>createHash('sha256').update(x).digest('hex')
export const read=file=>readFileSync(file,'utf8')
const json=file=>JSON.parse(read(file))
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim()
const sourcePaths=['src','scripts','public','content','tests','supabase','package.json','pnpm-lock.yaml','*.config.ts','tsconfig.json','index.html']
// These files only assess a finished build. A committed change to this exact
// set requires a new unit run. App, content, worker and build inputs stay pinned.
const reviewFiles=['scripts/beta-eligibility.ts','scripts/beta-first.ts','scripts/beta-candidate.mjs','tests/betaEligibility.test.ts']
function reviewRevision(commit){
 const changes=git('diff','--no-renames','--name-only',commit,'HEAD','--',...sourcePaths)
 if(!changes)return
 if(changes.split('\n').some(file=>!reviewFiles.includes(file)))throw Error('후보와 현재 소스가 달라요.')
 return hash(git('ls-tree','-r','HEAD','--',...reviewFiles))
}
export function candidate(){
 const {localid,path}=json('.local/candidate.json')
 if(!/^[0-9a-f]{64}$/.test(localid)||path!=='.local/editions/'+localid)throw Error('잘못된 후보 경로')
 const source=json(path+'/manifest.json')
 const {preview,release,digests,workerHashes,environment,audit,previous,priorTrial}=source
 if(preview!==false||!releaseShape(release)||source.localid!==localid||
  manifestId(source)!==localid)throw Error('빌드 판정값 오류')
 if(previous&&priorTrial)throw Error('기존 배포판과 시험판은 동시에 유지할 수 없어요.')
 if(previous)previousPlan(previous.release,release,previous.plan)
 if(priorTrial)priorTrialFor(priorTrial,release)
 const fallback=previous??priorTrial
 if(fallback&&(!/^[0-9a-f]{64}$/.test(fallback.localid)||digests['restricted/'+fallback.release.id+'.zip']!==fallback.release.id))
  throw Error('기존 배포판이 포함되지 않았어요.')
 if(git('status','--porcelain','--untracked-files=all','--',...sourcePaths))throw Error('후보와 현재 소스가 달라요.')
 const review=reviewRevision(release.commit)
 const inventory=readdirSync(path+'/assets',{recursive:true,withFileTypes:true})
 for(const entry of inventory)if(!entry.isFile()&&!entry.isDirectory())throw Error('잘못된 배포 파일')
 const actual=inventory.filter(e=>e.isFile()).map(e=>relative(resolve(path+'/assets'),resolve(e.parentPath,e.name)).replaceAll('\\','/')).sort()
 if(actual.join('\n')!==Object.keys(digests).sort().join('\n')||digests['restricted/'+release.id+'.zip']!==release.id)
  throw Error('파일 누락 또는 변경')
 for(const [key,stamp] of Object.entries(digests)){
  const bytes=readFileSync(path+'/assets/'+key)
  checkAssetLimit(actual.length,bytes.byteLength)
  if(hash(bytes)!==stamp)throw Error('배포 파일 불일치 '+key)
 }
 for(const [key,stamp] of Object.entries(workerHashes))if(hash(readFileSync(key))!==stamp)throw Error('접근 규칙 불일치 '+key)
 const current=checkCounts(json('.local/validation.json'),release.scope)
 if(current.issues.length||JSON.stringify(audit.grades)!==JSON.stringify(current.rows))throw Error('재검증 결과 불일치')
 for(const site of ['beta','check']){
  const config=json(path+'/'+site+'.jsonc')
  if(hash(JSON.stringify({API:config.vars.API,PUBLISHABLE:config.vars.PUBLISHABLE}))!==environment||config.name!==site||config.vars.CHANNEL!==site||config.vars.ORIGIN!=='https://'+site+'.dayling-study.workers.dev'||
    JSON.stringify(config.vars.RELEASES)!==JSON.stringify(fallback?[release,fallback.release]:[release])||
    config.main!=='../../../scripts/beta-worker.ts'||config.assets.directory!=='./assets'||config.assets.run_worker_first!==true||
    config.assets.html_handling!=='none'||config.assets.not_found_handling!=='none'||config.preview_urls!==false||
    config.workers_dev!==true||!config.vars.PUBLISHABLE.startsWith('sb_publishable_')||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.vars.API))
    throw Error('배포 환경 설정 불일치')
 }
 const folder=path+'/results'
 mkdirSync(folder,{recursive:true})
 return {source,folder,path,localid,release,review}
}
export function writeResult(c,name,tests,log){
 if(!suites.includes(name)||!Number.isSafeInteger(tests)||tests<1)throw Error('시험 결과 없음')
 const proof={candidate:c.localid,at:new Date().toISOString(),passed:true,tests,hash:hash(readFileSync(log))}
 if(name==='unit'&&c.review)proof.review=c.review
 writeFileSync(c.folder+'/'+name+'.json',JSON.stringify(proof,null,2))
}
export function receipts(c){
 const {folder}=c
 const tracked=(keys,ext)=>Object.fromEntries(keys.flatMap(name=>{
  const file=folder+'/'+name+'.json',evidence=folder+'/'+name+ext
  if(!existsSync(file)||!existsSync(evidence))return []
  const record=json(file),bytes=readFileSync(evidence)
  if(name==='unit'&&record.review!==c.review)return []
  return bytes.length&&record.hash===hash(bytes)?[[name,record]]:[]
 }))
 const prior=c.source.previous
 // An expansion or hotfix must have its matching fallback actually packaged.
 const {plan,live}=prior?previousPlan(prior.release,c.release,prior.plan):{plan:{kind:'first',scope:'intro'},live:null}
 const evidence={automatic:tracked(suites,'.log'),devices:tracked(phones,'.txt'),real:tracked([...realChecks,...onlineChecks],'.txt')}
 return {evidence,plan,live}
}
export function decision(c){
 const {evidence,plan,live}=receipts(c)
 return evaluate(c.source,evidence,plan,live)
}
