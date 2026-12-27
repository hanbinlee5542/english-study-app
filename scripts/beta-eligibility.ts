import {z} from 'zod'
import {checkCounts,checkPlan,initialVersion,releasePlan,stableVersion} from './beta-policy.ts'
import {releaseShape} from '../src/beta/release.ts'
import {deviceDecision,proof,Review,type Edition} from './beta-impact.ts'
export {phones,realChecks} from './beta-impact.ts'

export const suites=['validation','unit','build','gateway','beta','pc','mobile','cloud'] as const
export const releasePolicy='dayling-all-v3'
const sha=z.string().regex(/^[\da-f]{64}$/)
const automated=proof.extend({tests:z.number().int().positive()})
const observations=z.object({
 automatic:z.record(z.string(),z.unknown()),devices:z.record(z.string(),z.unknown()),
 real:z.record(z.string(),z.unknown()),review:z.instanceof(Review).optional()
})
export type Candidate=Edition&{audit:{grades:unknown}}

// Automated results always belong to this candidate and verification plan.
// Only independently verified, unaffected observations can be retained.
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
 const automatic:string[]=[]
 for(const name of suites)if(!valid(automated.safeParse(input.automatic[name]).data))automatic.push(name)
 const routine=requested.success&&requested.data.kind==='update'&&requested.data.change==='routine'
 const {external,hardware,impact,unobserved,simulation}=deviceDecision(candidate,input,
  !automatic.length&&routine&&!reasons.length?'full':undefined)
 if(automatic.length)reasons.push('회귀 시험 대기 '+automatic.join(', '))
 if(external.length)reasons.push('실제 서비스 확인 대기 '+external.join(', '))
 if(hardware.length)reasons.push('실기기 확인 대기 '+hardware.join(', '))
 return {ready:reasons.length===0,reasons,rows,automatic,external,hardware,
  ...(impact?{impact}:{}),...(simulation?{simulation,unobserved}:{})}
}
