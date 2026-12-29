import {z} from 'zod'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {requireThat,fingerprint} from './vault.mjs'
import {stableVersion} from '../../src/beta/release.ts'

const sha=z.string().regex(fingerprint)
const count=z.number().int().nonnegative().safe()
const time=z.string().max(40).refine(t=>Number.isFinite(Date.parse(t)))
const version=z.string().refine(stableVersion)
const flag=z.boolean()
// Only this narrow aggregate is accepted. No contacts or individual documents.
const filters=z.strictObject({
 grade:z.number().int().min(-1).max(6).nullable(),level:count,types:z.array(z.string().regex(/^[a-zA-Z-]{1,30}$/)).max(15),
 rate:z.number().positive(),size:count,exact:flag,topic:flag,manual:flag,search:flag,repeats:count,media:flag.nullable(),
 automatic:flag.nullable(),autoAnswer:flag
})
const row=z.strictObject({
 at_time:time,live:version,trial:version.nullable(),live_pack:sha,trial_pack:sha.nullable(),
 active:sha,staged:sha.nullable(),fallback:sha.nullable(),initial:count.nullable(),staged_review:sha.nullable(),
 other_docs:count,other_attempts:count,attempts:count,today:count,saved_sessions:count,active_sessions:count,filters,
 paused:flag,blocked:flag,daily_messages:count,hourly_per_person:count,max_friends:count,
 friends:count,operators:count,trial_seats:count,recent_people:count,db_bytes:count,path_count:count,auth_paths:sha,
 active_trial:count,granted:time,generation:count,messages:count,failed:count,
 last_failure:time.nullable(),last_request:time.nullable(),last_authenticated:time.nullable(),recent_confirmations:z.array(time).max(6)
})
// Inputs come from the existing read-only release audit. These are not
// guesses or defaults. A provider change invalidates the recorded mail path.
const input=z.strictObject({
 project:z.string().regex(/^[a-z0-9-]{8,40}$/),plan:z.literal('free'),status:z.literal('ACTIVE_HEALTHY'),
 edge:z.strictObject({slug:z.literal('dayling-code'),version:count,status:z.literal('ACTIVE'),
  updated_at:count,verify_jwt:flag,ezbr_sha256:sha}),
 providerRevision:z.string().regex(/^[A-Za-z0-9._-]{1,50}$/),
 workerBudgetChecked:z.literal(true),mailBudgetChecked:z.literal(true),dictionaryF0BindingChecked:z.literal(true),
 db:row
})
export const fresh=(at,now=Date.now(),minutes=10)=>{
 const diff=now-Date.parse(at)
 return diff>=-30000&&diff<=minutes*60000
}
export function snapshot(value,target,now=Date.now()){
 const v=input.safeParse(value).data
 requireThat(v&&'https://'+v.project+'.supabase.co'===target.api&&fresh(v.db.at_time,now),'snapshot')
 const d=v.db
 requireThat(!d.paused&&!d.blocked&&d.trial_seats===1&&d.active_trial===1&&d.operators===1&&
  d.generation>=1&&d.path_count===7&&d.friends<=d.max_friends&&d.failed===0&&
  d.messages<d.daily_messages&&d.hourly_per_person>0&&d.recent_people<50000&&d.db_bytes<500000000,'service')
 const route=createHash('sha256').update(JSON.stringify([target.environment,v.edge,v.providerRevision,
  d.auth_paths,d.generation,d.granted,d.hourly_per_person,d.daily_messages])).digest('hex')
 return {db:d,route}
}
export function phase(c,d){
 const old=c.source.previous
 requireThat(old&&old.plan.kind==='update'&&old.plan.change==='routine'&&old.release.scope==='all'&&
  old.release.app.split('.')[0]===c.release.app.split('.')[0],'not-routine')
 if(d.active===c.localid&&d.live_pack===c.release.id&&d.live===c.release.app&&d.fallback===old.localid&&
   d.staged===null&&d.initial===null&&d.trial_pack===c.release.id&&d.trial===c.release.app)return 'live'
 requireThat(d.live_pack===old.release.id&&d.live===old.release.app&&d.active===old.localid,'server-version')
 if(d.staged===null&&d.initial===null&&((d.trial_pack===old.release.id&&d.trial===old.release.app)||
   (!d.trial_pack&&!d.trial)))return 'before'
 requireThat(d.staged===c.localid&&d.trial_pack===c.release.id&&d.trial===c.release.app&&
  d.initial!==null&&d.attempts>=d.initial,'server-version')
 return 'trial'
}
export function pairReady(d){
 const f=d.filters
 requireThat(d.initial===d.attempts&&Number.isSafeInteger(d.initial),'reconcile')
 requireThat(!f.topic&&!f.search&&!f.exact&&f.types.length===1&&f.manual&&!f.autoAnswer&&
   f.grade!==null&&f.level>=1&&f.level<=8&&f.repeats===1&&f.size>0&&!f.automatic,'preferences')
 const midnight=new Date(Date.parse(d.at_time)+9*3600000).getUTCHours()
 requireThat(midnight!==23||new Date(d.at_time).getUTCMinutes()<50,'midnight')
}
export function compare(before,after,result){
 requireThat(before.route===after.route,'route-changed')
 const b=before.db,d=after.db
 requireThat(Date.parse(d.at_time)>=Date.parse(b.at_time)&&d.initial===b.initial&&d.attempts===b.attempts+2&&
  d.today===b.today+2&&b.today===result.before&&d.today===result.second&&
  d.saved_sessions===b.saved_sessions+2&&d.active_sessions===b.active_sessions&&
  d.other_attempts>=b.other_attempts&&d.friends===b.friends&&isDeepStrictEqual(d.filters,b.filters),'reconcile')
}
