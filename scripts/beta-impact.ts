import {createHash} from 'node:crypto'
import {z} from 'zod'
import {releaseShape,sameRelease,type Release} from '../src/beta/release.ts'

// Human observations are separate from the eight automated suites.
// Safari is the installation route. The installed iPhone app owns the
// online learning checks, including media in silent mode. iPhone offline
// scenarios still run in automation. Both Android surfaces retain them.
export const phones=['iphone-browser','iphone-installed','android-browser','android-installed'] as const
export const realChecks=['check-https','beta-https','external-mail','invited-study','operator','free-tier','two-device-online'] as const
const serviceCases=['external-mail','two-device-online'] as const
const core=['signIn','study','listening','retryMic','deniedMic','typedFallback','resume','offline','hints'] as const
export const safariEntry=['siteAccess','homeScreen'] as const
const iphoneStudy=core.filter(key=>key!=='offline')
export const casesFor=(name:string):DeviceCase[]=>name==='iphone-browser'?[...safariEntry]:
 name==='iphone-installed'?[...iphoneStudy,'silentMedia']:[...core]
export type DeviceCase=typeof core[number]|typeof safariEntry[number]|'silentMedia'
type Check=DeviceCase|typeof serviceCases[number]
export const effects={
 hints:['hints'],
 study:['study','hints','typedFallback','resume'],
 speech:['retryMic','deniedMic','typedFallback','study','resume'],
 audio:['listening','silentMedia','hints','retryMic'],
 iphoneVoice:['retryMic','deniedMic','silentMedia'],
 offline:['offline','resume','signIn','two-device-online'],
 sync:['study','resume','offline','two-device-online'],
 auth:['signIn','resume','offline',...safariEntry,'external-mail','two-device-online'],
 all:[...core,'silentMedia',...safariEntry,...serviceCases]
} as const satisfies Record<string,readonly Check[]>
export type Area=keyof typeof effects
type Environment=typeof phones[number]
type Service=typeof realChecks[number]
type Version={release:Release,localid:string}
export type Edition=Version & {
 preview:boolean,environment?:string,priorTrial?:Version,previous?:Version&{plan?:{kind:string,change?:string}}
}
const stamp=z.string().regex(/^[0-9a-f]{64}$/)
export const proof=z.object({
 candidate:stamp,at:z.iso.datetime(),hash:stamp,passed:z.literal(true),
 simulated:z.literal(false).optional(),mock:z.literal(false).optional(),deferred:z.literal(false).optional()
})
const mail=proof.extend({delivered:z.literal(true),authenticated:z.literal(true)})
const online=proof.extend({mode:z.undefined().optional(),pcToPhone:z.literal(true),phoneToPc:z.literal(true)})
// The browser pair still has to use the live online service in both
// directions, with independent storage. It cannot certify a real handset.
const clients=proof.extend({mode:z.literal('two-clients'),isolated:z.literal(true),pcToPhone:z.undefined().optional(),phoneToPc:z.undefined().optional(),
 firstToSecond:z.literal(true),secondToFirst:z.literal(true),serverMatched:z.literal(true),pending:z.literal(0)})
const device=proof.extend({
 model:z.string().trim().min(2),os:z.string().trim().min(2),browser:z.enum(['Safari','Chrome']),installed:z.boolean()
})
// A general study pass is insufficient for the accidental answer reveal.
const hints=z.object({stable:z.literal(true),tip:z.literal(true),hidden:z.literal(true),ungraded:z.literal(true)})
type Origin={candidate:string,at:string,hash:string}
type Device={model:string,os:string,items:Partial<Record<DeviceCase,Origin>>}
type History={edition:Edition,devices:Partial<Record<Environment,Device>>,real:Partial<Record<Service,Origin>>}
export type ImpactReport={
 from:string,id:string,areas:Area[],services:Service[],
 devices:Record<Environment,{current:DeviceCase[],reused:DeviceCase[],missing:DeviceCase[]}>
}

// Never deserialize a user-supplied plan. The loader compares the two
// packaged manifests, Git changes and original local receipts at each step.
export class Review {
 readonly from:string
 readonly target:string
 readonly areas:Area[]
 readonly id:string
 readonly history:History
 constructor(next:Edition,history:History,groups:Area[]){
  const prior=history.edition,link=next.priorTrial??next.previous
  if(!link||!!next.priorTrial===!!next.previous||prior.preview!==false||next.preview!==false||
     !stamp.safeParse(prior.localid).success||!stamp.safeParse(next.localid).success||
     !stamp.safeParse(next.environment).success||next.environment!==prior.environment||
     !releaseShape(link.release)||!releaseShape(prior.release)||!releaseShape(next.release)||
     prior.release.scope!=='all'||next.release.scope!=='all'||!sameRelease(link.release,prior.release)||
     link.localid!==prior.localid||prior.localid===next.localid||prior.release.id===next.release.id||
     groups.some(a=>!Object.hasOwn(effects,a)))throw Error('이전 판본 또는 변경 영향 범위가 일치하지 않아요.')
  this.target=next.localid
  this.from=prior.localid
  this.areas=[...new Set(groups)].sort()
  this.id=createHash('sha256').update(JSON.stringify([this.from,this.target,this.areas])).digest('hex')
  this.history=history
 }
 affected(key:Check,environment?:Environment){
  return this.areas.some(area=>(area!=='iphoneVoice'||environment==='iphone-installed')&&
   (effects[area] as readonly Check[]).includes(key))
 }
}

export type Observations={
 real:Record<string,unknown>,devices:Record<string,unknown>,review?:Review
}
const origin=({candidate,at,hash}:Origin):Origin=>({candidate,at,hash})
const valid=(record:Origin|undefined,id:string)=>record?.candidate===id&&Date.parse(record.at)<=Date.now()
export function coverage(c:Edition,observations:Observations){
 const {real,devices,review}=observations
 const link=c.priorTrial??c.previous
 const base=review instanceof Review&&review.target===c.localid&&review.from===link?.localid&&
  link&&sameRelease(link.release,review.history.edition.release)&&c.environment===review.history.edition.environment
   ?review:undefined
 const history:History={edition:c,real:{},devices:{}}
 const external:Service[]=[],hardware:Environment[]=[]
 const impact:ImpactReport|undefined=base?{from:base.from,id:base.id,areas:base.areas,services:[],devices:{} as ImpactReport['devices']}:undefined
 for(const name of realChecks){
  const schema=name==='two-device-online'?online:name==='external-mail'?mail:proof
  const now=schema.safeParse(real[name]).data
  if(now&&valid(now,c.localid)){history.real[name]=origin(now);continue}
  // An explicit failure or a damaged new receipt always takes precedence.
  if(!Object.hasOwn(real,name)&&base&&impact&&(name==='external-mail'||name==='two-device-online')&&
     !base.affected(name)&&base.history.real[name]){
   history.real[name]=base.history.real[name]
   impact.services.push(name)
  }else external.push(name)
 }
 for(const name of phones){
  const apple=name.startsWith('iphone-')
  const entry=devices[name] as Record<string,unknown>|undefined
  const fresh=device.safeParse(entry).data
  const now=fresh&&valid(fresh,c.localid)&&fresh.browser===(apple?'Safari':'Chrome')&&
   fresh.installed===name.endsWith('installed')?fresh:undefined
  const old=base?.history.devices[name]
  const match=now&&old&&now.model===old.model&&now.os===old.os
  const canUse=old&&(!Object.hasOwn(devices,name)||match)
  const current:DeviceCase[]=[],reused:DeviceCase[]=[],missing:DeviceCase[]=[]
  const captured=now??(canUse?old:undefined)
  const items:Device['items']={}
  for(const key of casesFor(name)){
   if(now&&(key==='hints'?hints.safeParse(entry?.hints).success:entry?.[key]===true)){
    current.push(key)
    items[key]=origin(now)
   }else if(canUse&&base&&!base.affected(key,name)&&old.items[key]&&(!entry||!Object.hasOwn(entry,key))){
    reused.push(key)
    items[key]=old.items[key]
   }else missing.push(key)
  }
  if(missing.length)hardware.push(name)
  if(captured)history.devices[name]={model:captured.model,os:captured.os,items}
  if(impact)impact.devices[name]={current,reused,missing}
 }
 return {hardware,external,impact,history}
}

export type Simulation={
 policy:'routine-v1',baseApp:string,mode:'full'|'focused',sync:'standard'|'two-clients'
}

// Observations stay in the ledger exactly as captured. Only the release
// decision can accept a tested routine update without physical handsets.
export function deviceDecision(c:Edition,observations:Observations,verified:'full'|'focused'|undefined){
 const {impact,external,hardware}=coverage(c,observations)
 const prior=c.previous
 const plan=prior?.plan
 let simulation:Simulation|undefined
 if(verified&&plan?.kind==='update'&&plan.change==='routine'&&prior&&impact&&
    prior.localid===impact.from&&prior.release.app.split('.')[0]===c.release.app.split('.')[0]&&
    !hardware.some(name=>Object.hasOwn(observations.devices,name))){
  const pair=clients.safeParse(observations.real['two-device-online']).data
  const two=!!pair&&valid(pair,c.localid)
  simulation={policy:'routine-v1',mode:verified,baseApp:prior.release.app,sync:two?'two-clients':'standard'}
  return {impact,external:two?external.filter(k=>k!=='two-device-online'):external,
   hardware:[] as typeof hardware,unobserved:hardware,simulation}
 }
 return {impact,external,hardware,unobserved:hardware,simulation}
}
