import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {unzipSync,strFromU8} from 'fflate'
import {digest,decide,inspect,policyId,weeklyKey} from './scope.mjs'
import {required,receipt,scopeDir,jobs} from './jobs.mjs'
import {suites} from '../../scripts/beta-eligibility.ts'
import {proof as originalProof} from '../../scripts/beta-impact.ts'
import {currentLog} from '../../scripts/beta-verification.ts'
import {archivedRelease} from '../../scripts/beta-previous.ts'

import {materialDelta} from './material.mjs'
export {materialDelta}

export const policy='dayling-focused-v1'
export function makePlan(base,candidate,verification,areas,diff,tools=policyId()){
 const p={base,candidate,verification,tools,areas,required:required(areas),diff}
 p.id=digest(JSON.stringify([policy,base,candidate,verification,tools,areas,p.required,diff]))
 return p
}
const stamp=/^[a-f0-9]{64}$/
export function verdict(plan,results){
 const expected=makePlan(plan.base,plan.candidate,plan.verification,plan.areas,plan.diff,plan.tools)
 return [plan.base,plan.candidate,plan.verification,plan.diff,plan.tools].every(k=>stamp.test(k))&&
  plan.base!==plan.candidate&&isDeepStrictEqual(plan,expected)&&
  plan.areas.every((a,i,l)=>!i||a>l[i-1])&&
  results.length===plan.required.length&&results.every((r,i)=>r&&r.key===plan.required[i]&&
   Number.isSafeInteger(r.tests)&&r.listed===r.tests&&r.tests>0&&r.tests<1e9&&stamp.test(r.hash))&&
  new Set(results.map(r=>r.hash)).size===results.length
}
function fullAt(folder,id,verification){
 try{
  let latest=0
  for(const key of suites){
   const f=folder+'/'+key
   const proof=JSON.parse(readFileSync(f+'.json','utf8')),raw=readFileSync(f+'.log')
   if(!originalProof.safeParse(proof).success||proof.candidate!==id||proof.verification!==verification||!Number.isSafeInteger(proof.tests)||proof.tests<1||
      proof.hash!==digest(raw)||!currentLog(raw.toString('utf8',0,256).split('\n')[0],id,verification,key)||
      !(Date.parse(proof.at)<=Date.now()))return null
   latest=Math.max(latest,Date.parse(proof.at))
  }
  return latest
 }catch{return null}
}
// A weekly audit is optional for a small release, not a waiting period.
// Read only the linked release chain. Unknown ancestry never grants a pass.
function history(from,verification){
 let {old,folder}=from
 const seen=new Set()
 while(old&&!seen.has(old.localid)){
  seen.add(old.localid)
  const at=fullAt(folder+'/results',old.localid,verification)
  if(!at&&suites.some(k=>existsSync(folder+'/results/'+k+'.log')))return null
  if(at){
   let cycle
   try{
    const m=JSON.parse(readFileSync(folder+'/results/weekly.json','utf8'))
    if(m.candidate===old.localid&&m.verification===verification&&m.week===weeklyKey(at))cycle=m.week
   }catch{}
   return {at,base:old.localid,steps:seen.size,cycle}
  }
  const next=old.previous
  if(!next)break
  const before=archivedRelease(next.localid,old.environment,false)
  if(!isDeepStrictEqual(next.release,before.old.release))break
  old=before.old;folder=before.folder
 }
 return null
}
function material(folder,edition){
 const zip=readFileSync(folder+'/assets/restricted/'+edition.release.id+'.zip')
 if(digest(zip)!==edition.release.id)throw Error('학습 자료 파일 불일치')
 const body=unzipSync(zip,{filter:f=>f.name==='material.json'})['material.json']
 if(digest(body)!==edition.files['material.json'].hash)throw Error('학습 자료 검증 실패')
 return JSON.parse(strFromU8(body))
}
export function assess(c,weekly=false,now=new Date()){
 const data=inspect(c),current=fullAt(c.folder,c.localid,c.verification)
 if(data.first||current)return {...decide({...data,covered:!!current}),fullAt:current,first:data.first}
 // An interrupted / failed full run cannot be downgraded to a narrow one.
 if(suites.some(k=>['.log','.json'].some(ext=>existsSync(c.folder+'/'+k+ext))))
  return {mode:'full',why:'전체 검사 실패·누락 또는 수정된 기록',areas:[],entries:data.entries}
 const baseline=history(data,c.verification)
 const entries=data.entries
 if(!baseline)entries.push({path:'verification',kind:'full',why:'이전 전체 검사 또는 검사 계획 확인 필요',areas:[]})
 const result=decide({...data,weekly,weeklyDone:baseline?.cycle===weeklyKey(now)})
 let delta
 if(result.mode==='focused'&&result.areas.some(area=>area==='material'||area==='audio')){
  try{
   delta=materialDelta(material(data.folder,data.old),material(c.path,c.source),{
    changed:entries.some(e=>e.path==='voice'),
    before:{folder:data.folder,edition:data.old},after:{folder:c.path,edition:c.source}
   })
  }catch(error){
   return {mode:'full',why:'자료·발음 연결 범위 미확정 · '+error.message,areas:result.areas,entries}
  }
 }
 const summary={...result,entries,baseline,delta,week:weeklyKey(now)}
 if(result.mode!=='focused')return summary
 const diff=digest(JSON.stringify({entries,delta}))
 const plan=makePlan(data.old.localid,c.localid,c.verification,result.areas,diff)
 return {...summary,plan}
}
// A scoped summary contains no full-suite passes. In particular a single
// test from the phone or desktop project cannot certify that whole suite.
export function omissions(plan,valid){
 return suites.map(suite=>{
  const chosen=plan.required.filter(key=>jobs[key].suite===suite)
  const done=valid.filter(r=>jobs[r.key].suite===suite).length
  const reason=!chosen.length?'이번 변경에 영향 없음':done===chosen.length?'개별 검사만 실행':
    done?'개별 검사 일부 완료':'개별 검사 대기 또는 실패'
  return {suite,reason}
 })
}
export function review(folder,plan){
 const valid=[],failed=[],pending=[]
 const start=scopeDir(folder,plan.id)+'/complete.json'
 for(const key of plan.required){
  const r=receipt(folder,plan,key)
  if(r===false)failed.push(key)
  else if(!r)pending.push(key)
  else valid.push(r)
 }
 const excluded=omissions(plan,valid)
 const selected={plan,results:valid,excluded}
 let complete=false
 if(existsSync(start))try{complete=isDeepStrictEqual(JSON.parse(readFileSync(start,'utf8')),selected)}catch{}
 return {complete:complete&&!!verdict(plan,valid),selected,failed,pending,tests:valid.reduce((n,r)=>n+r.tests,0)}
}
export function begin(folder,plan){
 const dir=scopeDir(folder,plan.id)
 mkdirSync(dir,{recursive:true})
 writeFileSync(dir+'/complete.json',JSON.stringify({complete:false}))
}
export function finish(folder,plan){
 const {selected}=review(folder,plan)
 if(!verdict(plan,selected.results))throw Error('필수 검사 실패 또는 누락')
 writeFileSync(scopeDir(folder,plan.id)+'/complete.json',JSON.stringify(selected,null,2)+'\n')
}
