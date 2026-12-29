import {hash} from '../../scripts/beta-candidate.mjs'
import {requireThat} from './vault.mjs'
import {pairReady,compare} from './snapshot.mjs'

const now=()=>new Date().toISOString()
const safe=x=>Number.isSafeInteger(x)&&x>=0
export const keyFor=c=>hash(JSON.stringify([c.localid,c.release.id,c.verification]))
export function validateResult(c,r){
 requireThat(r?.key===keyFor(c)&&r.result?.edition===c.release.id,'reconcile')
 const {result:a,stats:s,before}=r
 requireThat(safe(a.before)&&a.first===a.before+1&&a.onB===a.first&&a.second===a.first+1&&a.onA===a.second&&
   a.before===before.db.today&&a.isolated===true&&a.pending===0&&a.restored===true&&a.reopened===true&&
   a.noExternalAnswer===true&&a.mediaChecks===56&&s.slots===55&&s.ended===55&&s.verified===55&&
   Array.isArray(s.grades)&&s.grades.length===7&&s.grades.every(n=>safe(n)&&n>=3)&&s.grades.reduce((a,b)=>a+b,0)===27&&
   s.samples===27&&s.examples===27&&s.sentA===1&&s.sentB===1&&
   r.gates.check===200&&r.gates.admin===403&&r.gates.production===403&&r.gates.dictionary===true&&
   Date.parse(r.at)>=Date.parse(before.db.at_time)-30000&&Date.parse(r.at)<=Date.now()+30000,'reconcile')
}
export async function exerciseOnce(c,record,snapshot,gates,run,emit){
 const key=keyFor(c)
 const done=record.get('pair')
 if(done){
  validateResult(c,done)
  compare(done.before,snapshot,done.result)
  emit({state:'already-complete',submitted:0})
  return done
 }
 const progress=record.get('progress')
 // A lost HTTP response is not proof that a submission failed. Once a
 // write was possible, never guess by submitting the same exercise again.
 requireThat(!progress||progress.key===key&&progress.stage==='reading','reconcile')
 pairReady(snapshot.db)
 requireThat(gates.check===200&&gates.admin===403&&gates.production===403&&gates.dictionary===true,'permission')
 const stats={samples:0,examples:0,grades:Array(7).fill(0),sentA:0,sentB:0}
 const save=stage=>record.set('progress',{key,stage,at:now(),attempts:snapshot.db.attempts,stats})
 save('reading')
 const result=await run(event=>{
  const {name}=event
  if(name==='baseline')requireThat(event.isolated&&event.today===snapshot.db.today,'reconcile')
  if(name==='library-sample'){
   requireThat(safe(event.grade)&&event.grade<7&&safe(event.slot)&&safe(event.example),'samples')
   stats.grades[event.grade]++
   stats.samples++
   stats.examples++
   return
  }
  if(name==='sampled')Object.assign(stats,{slots:event.slots,verified:event.verified,ended:event.ended})
  if(name==='first-exercise'){
   requireThat(stats.samples===27&&stats.verified===55&&stats.ended===55,'samples')
   save('writing-a')
  }
  if(name==='first-to-second'){stats.sentA++;save('read-by-b')}
  if(name==='second-exercise'){requireThat(stats.sentA===1,'reconcile');save('writing-b')}
  if(name==='second-to-first'){stats.sentB++;save('read-by-a')}
  if(['baseline','media-check','sampled','first-to-second','second-to-first','preferences-restored'].includes(name))emit({state:name})
 })
 const receipt={key,at:now(),before:snapshot,gates,stats,result}
 validateResult(c,receipt)
 record.set('pair',receipt)
 save('complete')
 emit({state:'clients-complete',submitted:2,media:result.mediaChecks,pending:result.pending})
 return receipt
}
