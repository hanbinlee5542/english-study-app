import {execFileSync} from 'node:child_process'
import {isDeepStrictEqual} from 'node:util'
import {readFileSync} from 'node:fs'
import {archivedRelease} from '../../scripts/beta-previous.ts'
import {observationsFor} from '../../scripts/beta-candidate.mjs'
import {Review,coverage} from '../../scripts/beta-impact.ts'
import {sameRelease} from '../../src/beta/release.ts'
import {requireThat} from './vault.mjs'
import {journal} from './journal.mjs'
import {identicalLoginFiles,reviewedMaterialChanges} from './material-review.mjs'

const mail='external-mail'
const groups=['audio','hints','offline','speech','study','sync']
const git=(...args)=>execFileSync('git',args,{windowsHide:true,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:32*1024*1024})
function versionOnly(id){
 const value=JSON.parse(git('show',id+':package.json'))
 delete value.version
 return value
}
// Only lesson inputs, reviewed presentation surfaces and non-shipping files.
// A new route, database migration, SDK, unreviewed build tool, worker or entry asset
// invalidates mail reuse. An unchanged dependency list alone is insufficient.
export function lessonOnly(file){
 return /^(?:src\/(?:domain|content|media|styles)\/|content\/|tests\/|docs\/)/.test(file)||
  /^src\/ui\/(?:AnswerMeaning|Artwork|BookmarkFolder|Cards|Comparison|Feedback|Folders|Grammar|Home|Learn|Library|Organize|Pager|Picture|PromotionCard|Review|Speak|Stats|Study)\.tsx$/.test(file)||
  /^src\/ui\/illustrations\/[\w-]+\.tsx$/.test(file)||
  /^(?:README|0[1-9]_[^/]+)\.md$/.test(file)||/^ops\/trial-session\/[\w.-]+$/.test(file)
}
function unchangedCode(oldId,newId,old,next){
 if(![oldId,newId].every(s=>/^[a-f0-9]{40}$/.test(s)))return false
 const tokens=git('diff','--raw','--no-renames','--no-abbrev','-z',oldId,newId,'--').split('\0')
 if(tokens.pop()!==''||tokens.length%2!==0)return false
 const materials=[]
 for(let i=0;i<tokens.length;i+=2){
  const file=tokens[i+1]
  if(!/^:(?:100644|000000) (?:100644|000000) [a-f0-9]{40} [a-f0-9]{40} [MAD]$/.test(tokens[i]))return false
  if(file==='package.json'&&isDeepStrictEqual(versionOnly(oldId),versionOnly(newId)))continue
  if(!lessonOnly(file))materials.push([file,...tokens[i].split(' ').slice(2)])
 }
 if(!materials.length)return true
 return reviewedMaterialChanges(materials,old.release.content,next.release.content,id=>git('cat-file','blob',id))&&
  identicalLoginFiles(old,next)
}
function entry(source){
 return Object.fromEntries(Object.entries(source.digests).filter(([file])=>!file.startsWith('restricted/')))
}
function workerConfig(source){
 return ['check','beta'].map(channel=>{
  const config=JSON.parse(readFileSync('.local/editions/'+source.localid+'/'+channel+'.jsonc','utf8'))
  delete config.vars.RELEASES
  return config
 })
}
export function sameMail(old,next,code=unchangedCode,config=workerConfig){
 const p=next.previous
 return !!p&&p.plan?.kind==='update'&&p.plan.change==='routine'&&!next.priorTrial&&
  old.preview===false&&next.preview===false&&old.environment===next.environment&&p.localid===old.localid&&
  old.release.scope==='all'&&next.release.scope==='all'&&sameRelease(old.release,p.release)&&
  old.release.app.split('.')[0]===next.release.app.split('.')[0]&&
  ['index.html','entry.js','sw.js'].every(k=>!!old.digests[k])&&!!old.workerHashes['scripts/beta-worker.ts']&&
  isDeepStrictEqual(entry(old),entry(next))&&isDeepStrictEqual(old.workerHashes,next.workerHashes)&&
  isDeepStrictEqual(config(old),config(next))&&code(old.release.commit,next.release.commit,old,next)
}
export function direct(source,real){
 if(!Object.hasOwn(real,mail))return null
 const result=coverage(source,{devices:{},real}).history.real[mail]
 requireThat(result,'damaged-mail-proof')
 return result
}
export function bindReceipt(origin,audit){
 const date=Date.parse(origin.at)
 const authenticated=audit.db.recent_confirmations.some(t=>date-Date.parse(t)>=0&&date-Date.parse(t)<=30*60000)
 requireThat(authenticated&&Date.parse(audit.db.granted)<=date&&
   (!audit.db.last_failure||Date.parse(audit.db.last_failure)<date),'mail-confirmation')
 return {source:origin,route:audit.route}
}
export function knownReceipt(origin,record,audit){
 return !!origin&&isDeepStrictEqual(origin,record?.source)&&record?.route===audit.route&&
  (!audit.db.last_failure||Date.parse(audit.db.last_failure)<Date.parse(origin.at))
}
// Check every link back to the actual user-confirmed delivery. No synthesized
// mail receipt is ever written into a later release's results directory.
function archive(next){
 const {old,folder}=archivedRelease(next.previous.localid,next.environment,false)
 if(!sameMail(old,next))return null
 const results=folder+'/results'
 const reference=journal(results,old.localid).get('mail')
 if(!reference)return null
 return {old,reference,proof:direct(old,observationsFor(old,results).real)}
}
export function carried(source,audit,loadArchive=archive){
 const visited=new Set([source.localid])
 let next=source,expected
 while(next.previous){
  const entry=loadArchive(next)
  if(!entry)return null
  const {old,reference,proof}=entry
  if(visited.has(old.localid)||old.localid!==next.previous.localid||!reference?.source||
     reference.route!==audit.route||expected&&!isDeepStrictEqual(expected,reference.source))return null
  visited.add(old.localid)
  if(proof)return knownReceipt(proof,reference,audit)?proof:null
  expected=reference.source
  next=old
 }
 return null
}
export function planMail(source,evidence,audit,find=carried){
 const prior=evidence.review
 requireThat(prior instanceof Review&&source.previous?.localid===prior.from,'server-version')
 const own=direct(source,evidence.real)
 const inherited=own||prior.areas.includes('auth')?null:find(source,audit)
 const origin=own??inherited
 // This service workflow always requires two NEW independent clients. A
 // fresh probe is also required; handset observations never follow this path.
 const history={edition:prior.history.edition,devices:{},real:inherited?{[mail]:inherited}:{}}
 const areas=inherited&&prior.areas.includes('all')?groups:prior.areas
 const review=new Review(source,history,areas)
 return {mode:own?'received':inherited?'reused':'required',origin,evidence:{...evidence,review}}
}
