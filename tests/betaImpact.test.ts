import {expect,it} from 'vitest'
import {casesFor,coverage,effects,Review,type Area} from '../scripts/beta-impact'
import {affectedFile,difference} from '../scripts/beta-impact-files'
import {evaluate,suites,realChecks,phones,type Candidate} from '../scripts/beta-eligibility'
import {firstPlan,gradeNames} from '../scripts/beta-policy'
import {firstStatement,releaseReport} from '../scripts/beta-first'
import {transitionStatement} from '../scripts/beta-transition'
import {betaFixture} from './betaFixture'

const stamp=(key:string)=>key.repeat(64)
function edition(key:string,packageKey:string):Candidate{
 return {localid:stamp(key),preview:false,environment:stamp('e'),
  release:{scope:'all',id:stamp(packageKey),app:'v1.0.0',commit:key.repeat(40),content:'1.0'},
  audit:{grades:gradeNames.map(name=>({name,total:1,complete:1,word:1,phrase:0,sentence:0,
   pending:0,changed:0,excluded:0,issued:1,aliases:0,aliasOpen:0}))}}
}
const old=edition('1','a')
const link=(c:Candidate)=>({localid:c.localid,release:c.release})
const next={...edition('2','b'),priorTrial:link(old)}
const receipt=(c:Candidate)=>({candidate:c.localid,hash:stamp('0'),at:'2026-01-01T00:00:00.000Z',passed:true})
const hint={stable:true,tip:true,hidden:true,ungraded:true}
const carried=['external-mail','two-device-online']
const android=['android-browser','android-installed']
const apple=['iphone-browser','iphone-installed']
const allServices=(c:Candidate)=>Object.fromEntries(realChecks.map(k=>[k,{...receipt(c),
 ...(k==='two-device-online'?{pcToPhone:true,phoneToPc:true}:k==='external-mail'?{delivered:true,authenticated:true}:{})}]))
const automatic=(c:Candidate)=>Object.fromEntries(suites.map(k=>[k,{...receipt(c),tests:1}]))
const previously=(name:string,c=old)=>({
 ...receipt(c),model:'device',os:'OS 1',installed:name.endsWith('installed'),
 browser:name.startsWith('iphone')?'Safari':'Chrome'
})
function observed(c:Candidate,keys:readonly string[]=phones,withHints=true):Record<string,Record<string,unknown>>{
 return Object.fromEntries(keys.map(k=>[k,{...previously(k,c),
  ...Object.fromEntries(casesFor(k).filter(a=>a!=='hints').map(a=>[a,true])),...withHints?{hints:hint}:{}}]))
}
const base={real:allServices(old),devices:observed(old,android,false)}
const prior=coverage(old,base).history
function changes(devices:Record<string,unknown>={},areas:Area[]=['hints']){
 return {automatic:automatic(next),real:Object.fromEntries(Object.entries(allServices(next)).filter(([id])=>!carried.includes(id))),
  devices,review:new Review(next,prior,areas)}
}
const check=(e:unknown)=>evaluate(next,e,firstPlan,null)
const targeted=(name:string)=>({...previously(name,next),hints:hint})
const partial=()=>changes(Object.fromEntries(android.map(k=>[k,targeted(k)])))
const complete=()=>({...partial(),devices:{...partial().devices,...observed(next,apple)}})

it('keeps only unchanged observations and separates the two Android hint checks from the two first iPhone runs',()=>{
 const result=check(changes())
 expect(result.external).toEqual([])
 expect(result.hardware).toEqual(phones)
 expect(result.impact?.services).toEqual(carried)
 for(const k of phones){
  const row=result.impact!.devices[k]
  if(k.startsWith('android')){
   expect(row.reused).toEqual(casesFor(k).filter(a=>a!=='hints'))
   expect(row.missing).toEqual(['hints'])
  }else{
   expect(row.reused).toEqual([])
   expect(row.missing).toEqual(casesFor(k))
  }
  expect(row.current).toEqual([])
 }
 const stage=releaseReport(next,result)
 expect(stage.blocks.filter(a=>a.includes('영작 힌트만 확인'))).toHaveLength(2)
 expect(stage.blocks.filter(a=>a.includes('종합 확인 대기'))).toHaveLength(2)
 expect(JSON.stringify(stage)).not.toContain('OS 1')
 expect(check(partial()).hardware).toEqual(apple)
 expect(check(complete()).ready).toBe(true)
 expect(()=>firstStatement('publish',next,partial())).toThrow()
 for(const mode of phones){
  const e=complete()
  delete e.devices[mode]
  expect(check(e).hardware).toEqual([mode])
  expect(()=>firstStatement('publish',next,e)).toThrow()
 }
})
it('does not accept a former hint, a mismatched environment, a missing check, or a new failure',()=>{
 const otherwise=complete()
 const k='android-installed'
 const received=targeted(k)
 const patches=[
  {model:'another'},{os:'OS 2'},{installed:false},{browser:'Safari'},
  {hints:true},{hints:undefined},{deferred:true},{simulated:true},{mock:true},{offline:false},{passed:false},{candidate:old.localid},
  {hash:''},{at:'2999-01-01T00:00:00Z'},
  ...Object.keys(hint).map(key=>({hints:{...hint,[key]:false}}))
 ]
 for(const patch of patches){
  const tested={...otherwise,devices:{...otherwise.devices,[k]:{...received,...patch}}}
  expect(check(tested).hardware).toEqual([k])
 }
 const priorWithHints=coverage(old,{...base,devices:observed(old)}).history
 const validOld=new Review(next,priorWithHints,['hints'])
 expect(check({...otherwise,devices:{},review:validOld}).hardware).toEqual(phones)
 expect(check({...otherwise,review:{...validOld}}).ready).toBe(false)
 for(const bad of [{preview:true},{environment:stamp('d')},{priorTrial:undefined},{localid:old.localid}]){
  expect(()=>new Review({...next,...bad},prior,['hints'])).toThrow()
 }
 const changed=coverage({...next,localid:stamp('8')},otherwise)
 expect(changed.impact).toBeUndefined()
 expect(changed.hardware).toEqual(phones)
})
it('never reuses an automated suite or a live service other than a still-valid mail or online observation',()=>{
 for(const name of suites){
  const data=complete()
  data.automatic[name]={...receipt(old),tests:100}
  expect(check(data).automatic).toEqual([name])
  expect(()=>firstStatement('publish',next,data)).toThrow()
 }
 for(const key of realChecks){
  const record=complete()
  const real:Record<string,unknown>={...record.real,[key]:null}
  expect(check({...record,real}).external).toEqual([key])
  real[key]={...receipt(next),passed:false}
  expect(check({...record,real}).external).toEqual([key])
 }
 const auth=check(changes({},['auth']))
 expect(auth.external).toEqual(carried)
 expect(auth.impact!.devices['android-installed'].missing).toContain('signIn')
 expect(check(changes({},['sync'])).external).toEqual(['two-device-online'])
 for(const flag of ['pcToPhone','phoneToPc']){
  const earlier={...base,real:{...base.real,'two-device-online':{...base.real['two-device-online'],[flag]:false}}}
  expect(check({...complete(),review:new Review(next,coverage(old,earlier).history,['hints'])}).external).toEqual(['two-device-online'])
 }
 for(const flag of ['delivered','authenticated','simulated','mock']){
  const real={...base.real,'external-mail':{...base.real['external-mail'],[flag]:flag==='simulated'||flag==='mock'}}
  const review=new Review(next,coverage(old,{...base,real}).history,['hints'])
  expect(check({...complete(),review}).external).toEqual(['external-mail'])
 }
 const gaps=check(changes({},['all']))
 expect(gaps.external).toEqual(carried)
 for(const mode of phones)expect(gaps.impact!.devices[mode].reused).toEqual([])
})
it('unions all affected paths and cannot hide an earlier gap through a subsequent unrelated release',()=>{
 const latest={...edition('3','c'),priorTrial:link(next)}
 const middle=coverage(next,changes({},['speech','sync']))
 const review=new Review(latest,middle.history,['hints'])
 const last=coverage(latest,{devices:{},real:{},review})
 expect(last.impact!.devices['android-installed'].missing).toEqual(['study','retryMic','deniedMic','typedFallback','resume','offline','hints'])
 expect(last.history.real['external-mail']?.candidate).toBe(old.localid)
 expect(last.history.real['two-device-online']).toBeUndefined()
 expect(last.history.devices['android-installed']!.items.listening?.candidate).toBe(old.localid)
 const chain=coverage(next,complete())
 const checks=coverage(latest,{devices:{},real:{},review:new Review(latest,chain.history,['audio'])})
 expect(checks.impact!.devices['iphone-browser'].missing).toEqual(['listening','retryMic','hints','silentMedia'])
 expect(checks.impact!.devices['android-browser'].reused).toContain('typedFallback')
 expect(checks.history.devices['iphone-installed']!.items.offline?.candidate).toBe(next.localid)
})
it('limits the P02 hint review to the exact inspected changes and keeps later planning edits unclassified',()=>{
 const before='0377ace0c5f6ccd95a4a6fd8bd66a2a32af6a1ec',after='b2e3164df00bbc097ea17ad68a5d500715891340'
 expect(affectedFile('src/domain/plan.ts',before,after)).toEqual(['hints'])
 expect(affectedFile('src/domain/plan.ts',before,'b'.repeat(40))).toEqual(['all'])
 expect(affectedFile('src/domain/plan.ts','a'.repeat(40),after)).toEqual(['all'])
 expect(affectedFile('src/domain/catalog.ts',before,after)).toEqual(['all'])
})

it('uses narrow classifications only for reviewed edits, with conservative defaults for unknown or cross-cutting changes',()=>{
 expect(affectedFile('src/ui/Study.tsx','x','y')).toContain('sync')
 expect(affectedFile('src/domain/hints.ts','x','y')).toEqual(['hints'])
 expect(affectedFile('src/ui/Speak.tsx','x','y')).toContain('speech')
 expect(affectedFile('src/storage/merge.ts','x','y')).toContain('sync')
 expect(affectedFile('src/beta/access.ts','x','y')).toEqual(['all'])
 expect(affectedFile('scripts/new-build.mjs','x','y')).toEqual(['all'])
 const a={...old,files:{},digests:{},workerHashes:{}}
 for(const change of [{environment:stamp('d')},{workerHashes:{worker:'x'}},{digests:{'entry.js':'new'}}]){
  expect(difference(a,{...a,...change})).toEqual(['all'])
 }
})

it('T01 T06 T07 enforces method, provenance and case-level coverage in PostgreSQL',async()=>{
 const f=await betaFixture(link(old))
 const {db,value,set,enter,owner,tester,exchange}=f
 const subject=next.release
 const checkDb=(report:unknown,publish=true)=>value<boolean>(
  'dayling_private.dayling_release_ready($1::jsonb,$2::jsonb,$3)',[JSON.stringify(subject),JSON.stringify(report),publish])
 const run=async(sql:string)=>{
  await set('root')
  return (await db.query<{action:string}>(sql)).rows.map(r=>r.action)
 }
 try{
  const before=releaseReport(next,check(changes()))
  const full=releaseReport(next,check(complete()))
  const plan=full.impact!
  const gap=before.impact!
  expect(await checkDb(before,false)).toBe(true)
  expect(await checkDb(before)).toBe(false)
  expect(await checkDb(full)).toBe(true)
  const bad=[
   {impact:undefined},{impact:null},{deviceChecks:'full'},{policy:'dayling-all-v2'},
   {impact:{...plan,id:stamp('f')}},{impact:{...plan,from:stamp('0')}},
   {impact:{...plan,services:['free-tier']}},{impact:{...plan,areas:[]}},
   {impact:{...plan,devices:{}}},{impact:gap},{automatic:suites.slice(0,-1)}
  ]
  for(const change of bad)expect(await checkDb({...full,...change})).toBe(false)
  for(const name of phones){
   const item=plan.devices[name]
   const badCases=[
    {current:[]},{current:[...item.current,'hints']},{reused:[...item.reused,'hints']},
    {current:item.current.filter(x=>x!=='hints'),reused:[...item.reused,'hints']},
    {current:item.current.filter(x=>x!=='hints'),missing:['hints']},{missing:null}
   ]
   for(const patch of badCases){
    const impact={...plan,devices:{...plan.devices,[name]:{...item,...patch}}}
    expect(await checkDb({...full,impact})).toBe(false)
   }
  }
  // Every change group must have the same deny list in SQL and TypeScript.
  const available=coverage(old,{...base,devices:observed(old)}).history
  for(const key of Object.keys(effects) as Area[]){
   const review=new Review(next,available,[key])
   const direct={...complete(),devices:observed(next),real:allServices(next),review}
   const valid=releaseReport(next,check(direct))
   expect(await checkDb(valid),key).toBe(true)
   const empty=releaseReport(next,check({automatic:automatic(next),real:changes().real,devices:{},review}))
   expect(await checkDb(empty,false),key).toBe(true)
   for(const blocked of effects[key]){
    const modified=structuredClone(valid)
    if(blocked==='external-mail'||blocked==='two-device-online')modified.impact!.services.push(blocked)
    else{
     const item=modified.impact!.devices['iphone-installed']
     item.current=item.current.filter(k=>k!==blocked)
     item.reused.push(blocked)
    }
    expect(await checkDb(modified),key+'/'+blocked).toBe(false)
   }
  }
  await enter(owner)
  await enter(tester)
  await exchange(tester,{'attempts/old':{done:true}})
  const stage=firstStatement('replace-trial',next,changes(),old)
  expect(await run(stage)).toEqual(['trial'])
  await set(tester)
  await exchange(tester,{'attempts/new':{done:true}},1)
  expect(await run(firstStatement('trial',next,partial()))).toEqual(['trial'])
  expect(await value("(select report->'beforeAttempts' from dayling_private.beta_settings)")).toBe(1)
  const wrong={...complete(),devices:observed(next),real:allServices(next),review:new Review(next,prior,['audio'])}
  expect(await run(firstStatement('publish',next,wrong))).toEqual([])
  await expect(db.query('update dayling_private.beta_settings set live=trial,report=$1::jsonb',
   [JSON.stringify(releaseReport(next,check(wrong)))])).rejects.toThrow()
  await expect(db.query('update dayling_private.beta_settings set live=trial,report=$1::jsonb',
   [JSON.stringify({...full,impact:gap})])).rejects.toThrow()
  expect(await value('(select live is null from dayling_private.beta_settings)')).toBe(true)
  expect(await run(firstStatement('publish',next,complete()))).toEqual(['publish'])
  expect(await value('(select count(*)::int from dayling_private.dayling_documents)')).toBe(2)
  expect(await run(firstStatement('publish',next,complete()))).toEqual([])
  for(const role of ['anon','authenticated']){
   for(const fn of ['dayling_impact_ready(jsonb)','dayling_impact_guard()']){
    expect(await value("has_function_privilege($1::name,$2::text,'execute')",[role,'dayling_private.'+fn])).toBe(false)
   }
  }
 }finally{await db.close()}
},45000)

it('T09 T10 stages an impact-based update against exactly the verified base and retains rollback',async()=>{
 const f=await betaFixture()
 const {db,owner,tester,set,exchange,enter,value}=f
 const priorEdition={...old,localid:old.release.id}
 const release={...next.release,app:'v1.0.1'}
 const update={...edition('2','b'),release,previous:{...link(priorEdition),plan:{kind:'update' as const,scope:'all' as const}}}
 const previous=coverage(priorEdition,{devices:observed(priorEdition),real:allServices(priorEdition)}).history
 const review=new Review(update,previous,['hints'])
 const staged={...changes(),review}
 const ready={...staged,devices:Object.fromEntries(phones.map(k=>[k,{...previously(k,update),hints:hint}]))}
 const run=async(sql:string)=>{
  await set('root')
  return (await db.query<{action:string}>(sql)).rows.map(r=>r.action)
 }
 try{
  await enter(owner)
  await f.setRelease('beta',priorEdition.release)
  expect(await run(transitionStatement('trial',update,staged))).toEqual(['trial'])
  await enter(tester)
  await exchange(tester,{'attempts/version':{done:true}})
  expect(()=>transitionStatement('publish',update,staged)).toThrow()
  expect(await run(transitionStatement('publish',update,ready))).toEqual(['publish'])
  expect(await value("(select live->>'id' from dayling_private.beta_settings)")).toBe(update.release.id)
  expect(await run(transitionStatement('rollback',update,null))).toEqual(['rollback'])
  expect(await value("(select live->>'id' from dayling_private.beta_settings)")).toBe(priorEdition.release.id)
  expect(await value('(select count(*)::int from dayling_private.dayling_documents)')).toBe(1)
 }finally{await db.close()}
},45000)
