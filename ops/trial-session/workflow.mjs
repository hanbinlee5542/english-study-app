import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {candidate,receipts} from '../../scripts/beta-candidate.mjs'
import {evaluate} from '../../scripts/beta-eligibility.ts'
import {deviceDecision} from '../../scripts/beta-impact.ts'
import {transitionStatement} from '../../scripts/beta-transition.ts'
import {assess,review} from '../verification/proof.mjs'
import {focusedReport,statement} from '../verification/update.mjs'
import {withClients} from './browser.mjs'
import {authorize} from './session.mjs'
import {snapshot,phase,fresh} from './snapshot.mjs'
import {planMail,bindReceipt,knownReceipt,direct} from './mail.mjs'
import {journal} from './journal.mjs'
import {exerciseOnce} from './exercise.mjs'
import {confirmInbox,confirmServices} from './receipts.mjs'
import {guarded} from './transition.mjs'
import {requireThat} from './vault.mjs'

function stableTools(){
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],windowsHide:true}).trim()
 const paths=['ops/verification','ops/trial-session']
 requireThat(!git('status','--porcelain','--untracked-files=all','--',...paths)&&
  git('ls-files','--','ops/trial-session/workflow.mjs')&&git('ls-files','--','ops/verification/verify.mjs'),'uncommitted-tools')
}
function eligibility(c,audit){
 const {evidence:raw,plan,live}=receipts(c)
 const mail=planMail(c.source,raw,audit)
 const {evidence}=mail
 const scope=assess(c)
 const focused=scope.mode==='focused'?review(c.folder,scope.plan):null
 const automatic=focused?focused.complete:scope.mode==='covered'
 const details=focused?deviceDecision(c.source,evidence,automatic?'focused':undefined):evaluate(c.source,evidence,plan,live)
 const mode=focused?'focused':'full'
 const state={automatic,mode,mail:mail.mode,origin:mail.origin??null,review:evidence.review.id,
  waiting:details.external,devices:details.hardware,sync:details.simulation?.sync??null}
 const validate=()=>{
  requireThat(automatic&&!details.external.some(k=>k.endsWith('-https'))&&details.simulation?.mode===mode,'prerequisites')
  if(focused)focusedReport(c.source,evidence,focused)
  else requireThat(!details.automatic.length&&!details.hardware.length&&details.reasons.length===(details.external.length?1:0),'prerequisites')
 }
 const sql=action=>{
  validate()
  if(action==='publish'){
   requireThat(!details.hardware.length&&!details.external.length&&state.sync==='two-clients'&&
    (focused||details.ready)&&!!mail.origin,'prerequisites')
  }
  return guarded(focused?statement(action,c.source,evidence,focused):transitionStatement(action,c.source,evidence),audit.db)
 }
 return {state,validate,sql}
}
function verifiedMail(c,record,audit,state){
 requireThat(state.origin,'mail-confirmation')
 const bound=record.get('mail')
 if(bound)requireThat(knownReceipt(state.origin,bound,audit),'route-changed')
 else record.set('mail',state.mail==='received'?bindReceipt(state.origin,audit):{source:state.origin,route:audit.route})
}
function phaseCheck(c,db,state){
 requireThat(phase(c,db)==='trial'&&db.staged_review===state.review,'server-version')
}
function refresh(c){
 const latest=candidate()
 requireThat(latest.localid===c.localid&&latest.verification===c.verification,'edition')
 return latest
}
// SQL is emitted only. The project connector executes the same guarded
// statement, checks its single transition event, and takes a NEW snapshot.
export async function workflow(action,c,t,lock,emit){
 const raw=readFileSync(0,'utf8')
 requireThat(raw.length>0&&raw.length<32768,'snapshot')
 const audit=snapshot(JSON.parse(raw.replace(/^\uFEFF/,'')),t)
 const db=audit.db
 const current=phase(c,db)
 const record=journal(c.folder,c.localid)
 if(action==='plan'){
  const {state}=eligibility(c,audit)
  emit({state:'plan',phase:current,linked:lock.exists(),lastStep:record.get('progress')?.stage??'start',...state})
  return
 }
 if(action==='anchor'){
  // A live release with an original receipt can bootstrap future updates.
  // Never backfill a trial or a release which itself reused a delivery.
  requireThat(current==='live','server-version')
  const proof=direct(c.source,receipts(c).evidence.real)
  requireThat(proof,'mail-confirmation')
  await authorize(t,lock,null,async(session,gates)=>{
   requireThat(gates.dictionary,'service')
   await withClients(t,session,1,async()=>true)
   verifiedMail(c,record,audit,{origin:proof,mail:'received'})
   emit({state:'bound-original',origin:proof,mailRequested:false})
  })
  return
 }
 stableTools()
 const initial=eligibility(c,audit)
 initial.validate()
 if(action==='trial'){
  requireThat(current==='before'||current==='trial','server-version')
  const expected=current==='trial'?t:{...t,release:c.source.previous.release}
  await authorize(expected,lock,null,async(_session,gates)=>{
   requireThat(gates.dictionary&&fresh(db.at_time),'service')
   return process.stdout.write(eligibility(refresh(c),audit).sql('trial')+'\n')
  })
  return
 }
 if(action==='postflight')requireThat(current==='live','server-version')
 else phaseCheck(c,db,initial.state)
 await authorize(t,lock,null,async(session,gates)=>{
  requireThat(gates.dictionary,'service')
  if(action==='confirm-inbox'){
   requireThat(initial.state.mail==='required','existing-proof')
   confirmInbox(c,record,audit)
   const next=eligibility(c,audit)
   verifiedMail(c,record,audit,next.state)
   emit({state:'recorded-inbox',origin:next.state.origin})
   return
  }
  if(action==='pair'){
   // Other independent checks can finish even while a new email is pending.
   if(initial.state.origin)verifiedMail(c,record,audit,initial.state)
   const {exercise}=await import('./pair.mjs')
   await exerciseOnce(c,record,audit,gates,step=>withClients(t,session,2,
    (a,b)=>exercise(a,b,t.release,step)),emit)
   return
  }
  verifiedMail(c,record,audit,initial.state)
  await withClients(t,session,1,async()=>true)
  requireThat(fresh(db.at_time),'snapshot')
  if(action==='postflight'){
   const prior=record.get('approval')
   requireThat(prior?.route===audit.route&&db.attempts>=prior.attempts,'reconcile')
   const actual=receipts(c).evidence.real
   for(const site of ['beta-https','check-https']){
    requireThat(actual[site]?.passed===true&&Date.parse(actual[site].at)>=Date.parse(prior.at),'postflight')
   }
   const existing=record.get('postflight')
   if(!existing)record.set('postflight',{at:new Date().toISOString(),candidate:c.localid,previous:db.fallback,mail:initial.state.mail})
   emit({state:'postflight',phase:current,pack:t.release.id.slice(0,8),mail:initial.state.mail,verified:true})
   return
  }
  requireThat(action==='publish','usage')
  confirmServices(c,record,audit,gates)
  const next=eligibility(refresh(c),audit)
  phaseCheck(c,db,next.state)
  verifiedMail(c,record,audit,next.state)
  process.stdout.write(next.sql('publish')+'\n')
 })
}
