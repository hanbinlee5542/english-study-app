import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {relative,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {checkAssetLimit,checkCounts,firstPlan,initialVersion} from './beta-policy.ts'
import {releaseShape} from '../src/beta/release.ts'
import {Review,coverage} from './beta-impact.ts'
import {difference,reviewedMail} from './beta-impact-files.ts'
import {archivedRelease,manifestId,previousPlan,priorTrialFor,workerReleases} from './beta-previous.ts'
import {suites,phones,realChecks,evaluate} from './beta-eligibility.ts'
import {currentLog,planExclusions,verificationId} from './beta-verification.ts'

export const hash=x=>createHash('sha256').update(x).digest('hex')
export const read=file=>readFileSync(file,'utf8')
const json=file=>JSON.parse(read(file))
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim()
const sourcePaths=['src','scripts','public','content','tests','supabase','package.json','pnpm-lock.yaml','*.config.ts','tsconfig.json','index.html',...planExclusions]
export function candidate(){
 const {localid,path}=json('.local/candidate.json')
 if(!/^[0-9a-f]{64}$/.test(localid)||path!=='.local/editions/'+localid)throw Error('잘못된 후보 경로')
 const source=json(path+'/manifest.json')
 const {preview,release,digests,workerHashes,environment,audit,previous,priorTrial}=source
 if(preview!==false||!releaseShape(release)||source.localid!==localid||
  manifestId(source)!==localid)throw Error('빌드 판정값 오류')
 if(release.scope!=='all'||audit.scope!=='all'||release.app!=='v'+json('package.json').version||
  (!previous&&release.app!==initialVersion))throw Error('정식 출시 후보의 등급과 버전을 확인해 주세요.')
 if(previous&&priorTrial)throw Error('기존 배포판과 시험판은 동시에 유지할 수 없어요.')
 if(previous)previousPlan(previous.release,release,previous.plan)
 if(priorTrial)priorTrialFor(priorTrial,release)
 const fallback=previous??priorTrial
 if(fallback&&(!/^[0-9a-f]{64}$/.test(fallback.localid)||digests['restricted/'+fallback.release.id+'.zip']!==fallback.release.id))
  throw Error('기존 배포판이 포함되지 않았어요.')
 if(git('status','--porcelain','--untracked-files=all','--',...sourcePaths))throw Error('후보와 현재 소스가 달라요.')
 // Changed package inputs always require a rebuild. Verification-only
 // changes require fresh logs tied to the same immutable candidate.
 if(git('diff','--no-renames','--name-only',release.commit,'HEAD','--',...sourcePaths))throw Error('후보와 현재 소스가 달라요.')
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
    JSON.stringify(config.vars.RELEASES)!==JSON.stringify(workerReleases(source,site))||
    config.main!=='../../../scripts/beta-worker.ts'||config.assets.directory!=='./assets'||config.assets.run_worker_first!==true||
    config.assets.html_handling!=='none'||config.assets.not_found_handling!=='none'||config.preview_urls!==false||
    config.workers_dev!==true||!config.vars.PUBLISHABLE.startsWith('sb_publishable_')||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.vars.API))
    throw Error('배포 환경 설정 불일치')
 }
 const folder=path+'/results'
 mkdirSync(folder,{recursive:true})
 return {source,folder,path,localid,release,verification:verificationId()}
}
export function writeResult(c,name,tests,log){
 if(!suites.includes(name)||!Number.isSafeInteger(tests)||tests<1)throw Error('시험 결과 없음')
 if(!currentLog(read(log).split('\n',1)[0],c.localid,c.verification,name))throw Error('시험 로그의 대상이 달라요.')
 const proof={candidate:c.localid,verification:c.verification,at:new Date().toISOString(),passed:true,tests,hash:hash(readFileSync(log))}
 writeFileSync(c.folder+'/'+name+'.json',JSON.stringify(proof,null,2))
}
// A missing record can be matched with an unaffected past check. An
// explicit failure or a broken pair cannot be hidden by an older success.
function tracked(folder,keys,ext,c){
 return Object.fromEntries(keys.flatMap(name=>{
  const file=folder+'/'+name+'.json',evidence=folder+'/'+name+ext
  if(!existsSync(file)&&!existsSync(evidence))return []
  const invalid=ext==='.log'?[]:[[name,null]]
  if(!existsSync(file)||!existsSync(evidence))return invalid
  let record
  try{record=json(file)}catch{return invalid}
  const bytes=readFileSync(evidence)
  if(!record||!bytes.length||record.hash!==hash(bytes))return invalid
  if(ext==='.txt'&&(record.candidate!==c.localid||!bytes.includes(c.localid)))return invalid
  if(ext==='.log'&&(record.verification!==c.verification||
    !currentLog(bytes.toString('utf8',0,256).split('\n',1)[0],c.localid,c.verification,name)))return []
  return [[name,record]]
 }))
}
// Walk only manifest-linked editions. Never copy a former receipt into
// the new directory. Every edge is reviewed separately, so an untested
// change cannot disappear behind a later, unrelated patch.
export function observationsFor(source,folder,seen=new Set()){
 const result={devices:tracked(folder,phones,'.txt',source),real:tracked(folder,realChecks,'.txt',source)}
 const link=source.priorTrial??source.previous
 if(!link||link.release.scope!=='all')return result
 if(seen.has(source.localid))throw Error('판본 기록이 순환해요.')
 seen.add(source.localid)
 const {old,folder:prior}=archivedRelease(link.localid,source.environment,false)
 const areas=difference(old,source)
 const earlier=areas.includes('all')?{devices:{},real:{}}:observationsFor(old,prior+'/results',seen)
 const {history}=coverage(old,earlier)
 if(reviewedMail(old,source))history.devices={}
 return {...result,review:new Review(source,history,areas)}
}
export function receipts(c){
 const prior=c.source.previous
 // A release update or hotfix must have its matching fallback actually packaged.
 const {plan,live}=prior?previousPlan(prior.release,c.release,prior.plan):{plan:firstPlan,live:null}
 const evidence={automatic:tracked(c.folder,suites,'.log',c),...observationsFor(c.source,c.folder)}
 return {evidence,plan,live}
}
export function decision(c){
 const {evidence,plan,live}=receipts(c)
 return evaluate(c.source,evidence,plan,live)
}
