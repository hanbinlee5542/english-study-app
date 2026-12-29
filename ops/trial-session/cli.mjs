import {Stop,requireThat,exclusive,vault} from './vault.mjs'
import {candidate} from '../../scripts/beta-candidate.mjs'
import {target,authorize,official} from './session.mjs'
import {connect,withClients} from './browser.mjs'
const commands=['plan','anchor','trial','confirm-inbox','pair','publish','postflight']
const action=process.argv[2]
const emit=fields=>process.stdout.write(JSON.stringify({at:new Date().toISOString(),...fields})+'\n')
// Third-party diagnostics can contain URLs, request bodies and headers. Only
// the allow-listed event stream is written to the release log.
for(const name of ['log','warn','error','info','debug','trace','dir'])console[name]=()=>{}
const codes=new Set(['vault','in-use','already-connected','configuration','login-not-completed','browser-access','browser-incomplete','unexpected-request','revoked','reauthentication','network','network-or-client','identity','permission','production-gate','admin-gate','edition','debug-disabled','usage','windows-required','powershell-required','journal','snapshot','route-changed','server-version','service','midnight','reconcile','damaged-mail-proof','mail-confirmation','not-routine','preferences','samples','prerequisites','existing-proof','postflight','uncommitted-tools'])
async function start(){
 requireThat(!process.env.DEBUG&&!process.env.PWDEBUG&&!process.env.NODE_DEBUG&&!process.env.NODE_DEBUG_NATIVE&&!process.env.SSLKEYLOGFILE&&!process.env.NODE_OPTIONS&&!process.execArgv.length,'debug-disabled')
 requireThat(['status','connect','connect-before','reconnect','probe','probe-pair','forget',...commands].includes(action)&&process.argv.length===3,'usage')
 const c=candidate()
 const t=target(c)
 const lock=vault(t.binding)
 await exclusive(t.binding,async()=>{
  if(commands.includes(action)){
   const {workflow}=await import('./workflow.mjs')
   await workflow(action,c,t,lock,emit)
   return
  }
  if(action==='status'){emit({state:lock.exists()?'linked-unchecked':'not-connected'});return}
  if(action==='connect'||action==='connect-before')requireThat(!lock.exists(),'already-connected')
  if(action==='connect-before'){
   requireThat(c.source.previous?.plan?.change==='routine'&&c.source.previous.release.scope==='all','not-routine')
   t.release=c.source.previous.release
  }
  if(action==='forget'){
   if(lock.exists()){
    let remote=false
    try{
     const auth=official(t)
     await authorize(t,lock,null,async()=>{
      const result=await auth.signOut({scope:'local'})
      remote=!result.error
     },{auth})
    }finally{lock.remove();emit({state:'disconnected',remote})}
   }else emit({state:'not-connected'})
   return
  }
  const started=new Date().toISOString()
  const initial=['connect','connect-before','reconnect'].includes(action)?await connect(t,emit):null
  await authorize(t,lock,initial,async(session,gates)=>{
   emit({state:initial?'connected':'refreshed',pack:t.release.id.slice(0,8),...gates})
   if(initial&&action==='connect-before')return
   if(initial){
    const {journal}=await import('./journal.mjs')
    journal(c.folder,c.localid).set('inbox',{ownerSignIn:true,started,finished:new Date().toISOString(),pack:c.release.id})
    return
   }
   if(action==='probe-pair'){
    const {checkClients}=await import('./pair.mjs')
    const today=await withClients(t,session,2,(a,b)=>checkClients(a,b,t.release))
    emit({state:'pair-verified',pack:t.release.id.slice(0,8),isolated:true,today,pending:0,submitted:0,mailRequested:false})
    return
   }
   await withClients(t,session,1,async()=>true)
   emit({state:'verified',pack:t.release.id.slice(0,8),mailRequested:false})
  },{renew:action==='reconnect'})
 })
}
try{await start()}catch(e){
 const reason=e instanceof Stop&&codes.has(e.code)?e.code:'unavailable'
 emit({state:'blocked',reason})
 process.exitCode=reason==='in-use'?3:2
}
