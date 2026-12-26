import {createHash} from 'node:crypto'
import {lstatSync,readFileSync} from 'node:fs'
import {z} from 'zod'
import {releaseShape,type Release} from '../src/beta/release.ts'
import {checkCounts,checkPlan,releasePlan,initialVersion,newerVersion} from './beta-policy.ts'

// Only the target and its immediate predecessor belong on the Worker.
// Keeping one unchanged origin is important for the installed app's local data.
const sha=/^[0-9a-f]{64}$/
const digest=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex')
type Plan=Exclude<z.infer<typeof releasePlan>,{kind:'first'}>
export type Previous={localid:string,release:Release,plan:Plan}
export type PriorTrial=Pick<Previous,'localid'|'release'>
type Manifest={
 preview:boolean,release:Release,digests:Record<string,string>,workerHashes:Record<string,string>,
 environment:string,audit:{grades:unknown},files:unknown,previous?:Previous,priorTrial?:PriorTrial
}
// A previous trial remains selectable only on the check URL. A previous
// formal version, when present, may serve both channels during a cutover.
export function workerReleases({release,previous,priorTrial}:Pick<Manifest,'release'|'previous'|'priorTrial'>,channel:'check'|'beta'){
 const fallback=previous??(channel==='check'?priorTrial:undefined)
 return fallback?[release,fallback.release]:[release]
}
export function manifestId({preview,release,digests,workerHashes,environment,audit,files,previous,priorTrial}:Manifest){
 // JSON omits absent options so earlier manifests keep their exact identity.
 return digest(JSON.stringify({preview,release,digests,workerHashes,environment,audit,files,previous,priorTrial}))
}
// The check URL may still be serving a legacy trial. Keep its exact bytes
// until the protected switch. This never creates a live or rollback release.
export function priorTrialFor(prior:PriorTrial,next:Release):PriorTrial{
 if(!sha.test(prior.localid)||!releaseShape(prior.release)||!releaseShape(next)||
    next.scope!=='all'||next.app!==initialVersion||prior.release.id===next.id)
  throw Error('교체할 시험판과 최초 정식 후보을 확인해 주세요.')
 return {localid:prior.localid,release:prior.release}
}
export function previousPlan(old:Release,next:Release,raw:unknown){
 if(!releaseShape(old)||!releaseShape(next)||old.id===next.id||!newerVersion(old.app,next.app))
  throw Error('직전 정식판보다 높은 버전이 필요해요.')
 const live={scope:old.scope,commit:old.commit}
 const plan=releasePlan.safeParse(raw)
 if(!plan.success||
    plan.data.kind==='first'||plan.data.scope!==next.scope||checkPlan(plan.data,live).length)
  throw Error('기존 배포판과 업데이트 범위가 맞지 않아요.')
 return {plan:plan.data,live}
}

export function archivedRelease(localid:string,environment:string,preview:boolean){
 if(!sha.test(localid))throw Error('기존 후보 번호를 확인해 주세요.')
 const folder='.local/editions/'+localid
 const old=JSON.parse(readFileSync(folder+'/manifest.json','utf8')) as Manifest & {localid:string}
 if(!releaseShape(old.release)||old.localid!==localid||manifestId(old)!==localid||
    old.environment!==environment||old.preview!==preview||checkCounts(old.audit.grades,old.release.scope).issues.length)
  throw Error('기존 배포판이나 환경을 확인해 주세요.')
 return {old,folder}
}
export function carryOver(localid:string,next:Release,environment:string,preview:boolean,raw:unknown){
 const {old,folder}=archivedRelease(localid,environment,preview)
 const base={localid,release:old.release}
 const priorTrial=raw==='replace-trial'?priorTrialFor(base,next):undefined
 const previous:Previous|undefined=priorTrial?undefined:{...base,plan:previousPlan(old.release,next,raw).plan}
 const zip='restricted/'+old.release.id+'.zip',prefix='restricted/'+old.release.id+'/'
 if(old.digests[zip]!==old.release.id)throw Error('기존 자료 확인값이 없어요.')
 const files=new Map<string,{path:string,stamp:string}>()
 for(const [key,stamp] of Object.entries(old.digests)){
  if(key!==zip&&!key.startsWith(prefix))continue
  if(key!==zip&&!/^(0|[1-9]\d{0,5})\.bin$/.test(key.slice(prefix.length)))throw Error('기존 음성 파일 이름이 달라요.')
  const path=folder+'/assets/'+key
  if(!lstatSync(path).isFile()||digest(readFileSync(path))!==stamp)throw Error('기존 파일이 바뀌었어요. '+key)
  files.set(key,{path,stamp})
 }
 return {previous,priorTrial,files}
}
