import {z} from 'zod'
import {checkCounts,checkPlan,releasePlan} from './beta-policy.ts'
import {releaseShape,type Release} from '../src/beta/release.ts'

export const suites=['validation','unit','build','gateway','beta','pc','mobile','cloud'] as const
export const phones=['iphone-browser','iphone-installed','android-browser','android-installed'] as const
export const realChecks=['check-https','beta-https','external-mail','invited-study','two-device-sync','operator','free-tier'] as const
export const onlineChecks=['offline-deferral','two-device-online'] as const
const sha=z.string().regex(/^[\da-f]{64}$/)
const record=z.object({candidate:sha,at:z.iso.datetime(),hash:sha})
const proof=record.extend({passed:z.literal(true)})
const automated=proof.extend({tests:z.number().int().positive()})
// The operator can postpone real offline exercises for this first release only.
// The decision is a separate record. It is never a successful offline test.
const deferral=record.extend({
 status:z.literal('deferred'),scope:z.literal('first-intro'),
 checks:z.tuple([z.literal('offline-reopen'),z.literal('two-device-sync')])
}).strict()
const onlineSync=proof.extend({pcToPhone:z.literal(true),phoneToPc:z.literal(true)})
const device=proof.extend({
 model:z.string().trim().min(2),os:z.string().trim().min(2),browser:z.enum(['Safari','Chrome']),installed:z.boolean(),
 signIn:z.literal(true),study:z.literal(true),listening:z.literal(true),deniedMic:z.literal(true),
 resume:z.literal(true)
})
const fullDevice=device.extend({offline:z.literal(true)})
const onlineDevice=device.extend({scope:z.literal('online'),offline:z.literal('deferred')})
const observations=z.object({automatic:z.record(z.string(),z.unknown()),devices:z.record(z.string(),z.unknown()),real:z.record(z.string(),z.unknown())})
export type Candidate={localid:string,preview:boolean,release:Release,audit:{grades:unknown}}

// The command-line operator checks the proof files before this final decision.
// A mock browser, a build or a content percentage alone cannot open a site.
export function evaluate(candidate:Candidate,evidence:unknown,plan:unknown,live:unknown){
 const reasons=checkPlan(plan,live)
 const requested=releasePlan.safeParse(plan)
 if(candidate.preview!==false||!sha.safeParse(candidate.localid).success||!releaseShape(candidate.release)||
  !requested.success||requested.data.scope!==candidate.release.scope)reasons.push('배포 후보 또는 범위 불일치')
 const {rows,issues}=checkCounts(candidate.audit.grades,requested.success?requested.data.scope:'intro')
 reasons.push(...issues)
 const result=observations.safeParse(evidence)
 const input=result.success?result.data:{automatic:{},devices:{},real:{}}
 function valid(value:{candidate:string,at:string}|undefined){
  return value?.candidate===candidate.localid&&Date.parse(value.at)<=Date.now()
 }
 const onlineOnly=requested.success&&requested.data.kind==='first'&&live===null&&
  candidate.release.scope==='intro'&&valid(deferral.safeParse(input.real['offline-deferral']).data)
 const automatic:string[]=[],external:string[]=[],hardware:string[]=[],deferred:string[]=[]
 for(const name of suites)if(!valid(automated.safeParse(input.automatic[name]).data))automatic.push(name)
 for(const name of realChecks){
  if(name==='two-device-sync'&&onlineOnly){
   deferred.push(name)
   if(!valid(onlineSync.safeParse(input.real['two-device-online']).data))external.push('two-device-online')
  }else if(!valid(proof.safeParse(input.real[name]).data))external.push(name)
 }
 for(const name of phones){
  const matches=(d:z.infer<typeof device>|undefined)=>d&&valid(d)&&d.installed===name.endsWith('installed')&&
   d.browser===(name.startsWith('iphone')?'Safari':'Chrome')
  if(matches(fullDevice.safeParse(input.devices[name]).data))continue
  if(onlineOnly){
   deferred.push(name+'-offline-reopen')
   if(matches(onlineDevice.safeParse(input.devices[name]).data))continue
  }
  hardware.push(name)
 }
 if(automatic.length)reasons.push('회귀 시험 대기 '+automatic.join(', '))
 if(external.length)reasons.push('실제 서비스 확인 대기 '+external.join(', '))
 if(hardware.length)reasons.push('실기기 확인 대기 '+hardware.join(', '))
 return {ready:reasons.length===0,reasons,rows,automatic,external,hardware,onlineOnly,deferred}
}
