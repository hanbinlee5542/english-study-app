import {z} from 'zod'
import {checkCounts,checkPlan,initialVersion,releasePlan,stableVersion} from './beta-policy.ts'
import {releaseShape,type Release} from '../src/beta/release.ts'

export const suites=['validation','unit','build','gateway','beta','pc','mobile','cloud'] as const
export const phones=['iphone-browser','iphone-installed','android-browser','android-installed'] as const
export const realChecks=['check-https','beta-https','external-mail','invited-study','operator','free-tier','two-device-online','two-device-sync'] as const
const sha=z.string().regex(/^[\da-f]{64}$/)
const yes=z.literal(true)
const proof=z.object({candidate:sha,at:z.iso.datetime(),hash:sha,passed:yes})
const automated=proof.extend({tests:z.number().int().positive()})
const online=proof.extend({pcToPhone:yes,phoneToPc:yes})
const merged=proof.extend({reverseReconnect:yes,repeatedSync:yes,firstResults:yes,review:yes,progress:yes,notes:yes,noDuplicates:yes,pending:z.literal(0)})
const device=proof.extend({
 model:z.string().trim().min(2),os:z.string().trim().min(2),browser:z.enum(['Safari','Chrome']),installed:z.boolean(),
 signIn:yes,study:yes,listening:yes,retryMic:yes,deniedMic:yes,typedFallback:yes,
 resume:yes,offline:yes,silentMedia:z.boolean().optional()
})
const observations=z.object({automatic:z.record(z.string(),z.unknown()),devices:z.record(z.string(),z.unknown()),real:z.record(z.string(),z.unknown())})
export type Candidate={localid:string,preview:boolean,release:Release,audit:{grades:unknown}}

// Evidence belongs to the exact packaged build. No earlier deferral or
// simulated browser run can replace sign-off on a physical device.
export function evaluate(candidate:Candidate,evidence:unknown,plan:unknown,live:unknown){
 const reasons=checkPlan(plan,live)
 const requested=releasePlan.safeParse(plan)
 if(candidate.preview!==false||!sha.safeParse(candidate.localid).success||!releaseShape(candidate.release)||
   candidate.release.scope!=='all'||!stableVersion(candidate.release.app)||!requested.success||
   (requested.data.kind==='first'&&candidate.release.app!==initialVersion))reasons.push('정식 출시 후보의 버전 또는 범위 불일치')
 const {rows,issues}=checkCounts(candidate.audit.grades,'all')
 reasons.push(...issues)
 const result=observations.safeParse(evidence)
 const input=result.success?result.data:{automatic:{},devices:{},real:{}}
 function valid(value:{candidate:string,at:string}|undefined){
  return value?.candidate===candidate.localid&&Date.parse(value.at)<=Date.now()
 }
 const automatic:string[]=[],external:string[]=[],hardware:string[]=[]
 for(const name of suites)if(!valid(automated.safeParse(input.automatic[name]).data))automatic.push(name)
 for(const name of realChecks){
  const schema=name==='two-device-online'?online:name==='two-device-sync'?merged:proof
  if(!valid(schema.safeParse(input.real[name]).data))external.push(name)
 }
 for(const name of phones){
  const d=device.safeParse(input.devices[name]).data
  const apple=name.startsWith('iphone')
  if(!d||!valid(d)||d.installed!==name.endsWith('installed')||d.browser!==(apple?'Safari':'Chrome')||
   (apple&&d.silentMedia!==true))hardware.push(name)
 }
 if(automatic.length)reasons.push('회귀 시험 대기 '+automatic.join(', '))
 if(external.length)reasons.push('실제 서비스 확인 대기 '+external.join(', '))
 if(hardware.length)reasons.push('실기기 확인 대기 '+hardware.join(', '))
 return {ready:reasons.length===0,reasons,rows,automatic,external,hardware}
}
