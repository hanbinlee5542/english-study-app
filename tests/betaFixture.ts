import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {gradeNames} from '../scripts/beta-policy'
import {releaseReport} from '../scripts/beta-first'
import {phoneCheckSQL,iphoneVoiceSQL} from '../scripts/beta-verification.ts'

// A private, throwaway Postgres instance. No Supabase credentials or actual
// addresses are used. The same migrations run in publication order.
export const firstRelease={scope:'all' as const,id:'a'.repeat(64),commit:'b'.repeat(40),content:'2026.12.26.305',app:'v1.0.0'}
export const allRelease={...firstRelease,id:'c'.repeat(64),app:'v1.0.1'}
export type Actor={name:string,id:string,session:string,channel:'beta'|'check'}
export async function betaFixture(legacyTrial?:{localid:string,release:object}){
 const db=new PGlite()
 await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users(
    id uuid primary key,email text not null unique,email_confirmed_at timestamptz,
    is_anonymous boolean not null default false,banned_until timestamptz,deleted_at timestamptz
  );
  create table auth.sessions(
    id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz default clock_timestamp(),not_after timestamptz
  );
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.user_id',true),'')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('session_id',current_setting('request.session_id',true)) $$;
  grant usage on schema auth to authenticated;
 `)
 for(const name of ['20261223133039_dayling_account_sync','20261223233643_dayling_exchange_page','20261224161959_invite_only_beta']){
  await db.exec(await readFile('supabase/migrations/'+name+'.sql','utf8'))
 }
 if(legacyTrial){
  await db.query("update dayling_private.beta_settings set trial=$1::jsonb,report=$2::jsonb",
   [JSON.stringify(legacyTrial.release),JSON.stringify({candidateId:legacyTrial.localid,deviceChecks:'online',deferred:['two-device-sync']})])
 }
 await db.exec(await readFile('supabase/migrations/20261226012422_dayling_formal_release.sql','utf8'))
 await db.exec(await readFile('supabase/migrations/20261226025137_dayling_mobile_offline_checks.sql','utf8'))
 await db.exec(await readFile('supabase/migrations/20261226054308_dayling_impact_review.sql','utf8'))
 await db.exec(await readFile(phoneCheckSQL,'utf8'))
 await db.exec(await readFile(iphoneVoiceSQL,'utf8'))
 await db.exec(await readFile('supabase/migrations/20270101104736_operator_invite_mail.sql','utf8'))
 const value=async<T=unknown>(sql:string,params:unknown[]=[]) =>
  (await db.query<{v:T}>('select '+sql+' as v',params)).rows[0]?.v
 async function set(actor:Actor|'service_role'|'anon'|'root'){
  await db.exec('reset role')
  if(actor==='root')return
  if(typeof actor==='string'){await db.exec('set role '+actor);return}
  await db.exec('set role authenticated')
  await db.query("select set_config('request.user_id',$1,false),set_config('request.session_id',$2,false)",[actor.id,actor.session])
 }
 const code=async(op:string,a:Actor,id:string)=>{
  await set('service_role')
  return value<string>('public.dayling_code($1,$2,$3,$4,$5,$6)',[op,a.name,a.channel,id,a.id,a.session])
 }
 const person=(name:string,channel:Actor['channel']='beta'):Actor=>({id:randomUUID(),session:randomUUID(),name,channel})
 const owner=person('operator@example.test')
 const tester=person('trial@example.test','check')
 await db.query("insert into dayling_private.beta_people(email,kind) values ($1,'operator'),($2,'trial')",[owner.name,tester.name])
 const setRelease=async(channel:Actor['channel'],release:object|null=firstRelease)=>{
  await set('root')
  // Identity tests need deterministic open/closed states. Drive the real
  // database guard with a synthetic local report, never a real receipt.
  const {live,report}=await value<{live:typeof firstRelease|null,report:Record<string,unknown>}>(
   "(select jsonb_build_object('live',live,'report',report) from dayling_private.beta_settings)")
  if(release===null){
   await db.exec("update dayling_private.beta_settings set report=jsonb_build_object('paused',jsonb_build_object('release',live)),trial=null,live=null")
   return
  }
  if(live&&release===firstRelease&&report.rollback){
   await db.exec("update dayling_private.beta_settings set live=report->'rollback'->'release',trial=report->'rollback'->'release',report=report->'rollback'")
   return
  }
  const r=release as typeof firstRelease
  const rows=gradeNames.map(name=>({name,total:1,complete:1,word:1,phrase:0,sentence:0,
    pending:0,changed:0,excluded:0,aliases:0,aliasOpen:0,issued:1}))
  const verified=releaseReport({localid:r.id,release:r,preview:false,audit:{grades:rows}},
   {ready:true,rows,reasons:[],external:[],hardware:[],automatic:[]})
  const staged=live||report.paused?{...report,upcoming:{...verified,kind:live?'update':'hotfix'}}:verified
  await db.query('update dayling_private.beta_settings set trial=$1::jsonb,report=$2::jsonb',
   [JSON.stringify(r),JSON.stringify(staged)])
  if(channel==='beta')await db.query('update dayling_private.beta_settings set live=trial,report=$1::jsonb',
   [JSON.stringify(live?{...verified,rollback:report}:verified)])
 }
 async function provision(a:Actor,confirmed=true){
  await set('root')
  if(!await value('exists(select from auth.users where id=$1)',[a.id])){
   await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,case when $3 then clock_timestamp() end)',[a.id,a.name,confirmed])
  }
  await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[a.session,a.id])
 }
 const enter=async(a:Actor)=>{
  const id=randomUUID()
  for(const [action,expected]of [['begin','reserved'],['ready','ready'],['try','verify'],['activate','active']]){
   const result=await code(action,a,id)
   if(result!==expected)throw new Error('Test entry failed at '+action+' '+result)
   if(action==='begin')await provision(a)
  }
  await set(a)
 }
 const access=(a:Actor)=>value<{admin?:boolean,allowed:boolean,release?:typeof firstRelease|null}>('public.dayling_access($1)',[a.channel])
 const manage=(op='list',name='',version:number|null=null)=>value<{error?:string,members:{address:string,version:number,status:string}[],events:{action:string}[]}>('public.dayling_invites($1,$2,$3)',[op,name,version])
 const exchange=(a:Actor,patch:object={},rev=0,page=false,after:string|null=null)=>
  value<{revision:number,accepted:boolean,documents:Record<string,object>}>('public.dayling_exchange'+(page?'_page($1,$2,$3,$4)':'($1,$2,$3)'),[rev,JSON.stringify(patch),a.id,...page?[after]:[]])
 const expireCooldown=async()=>{
  await set('root')
  await db.exec("update dayling_private.beta_messages set requested=requested-interval '61 seconds'")
 }
 return {db,code,value,person,setRelease,set,provision,enter,owner,tester,access,manage,exchange,expireCooldown}
}
