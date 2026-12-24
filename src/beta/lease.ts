// The server is the sole issuer of new permission. Local writes may only
// advance observed time. Nothing below grants access to a server resource.
export const offlineLimit=168*60*60*1000
export type Binding={user:string,session:string,device:string,version:string}
export type Lease=Binding&{checked:number,localStart:number,seen:number}
export type LockReason='unverified'|'account'|'clock'|'expired'|'refused'|'incomplete'
export type LeaseResult={allowed:false,reason:LockReason}|{allowed:true,until:number,remaining:number,lease:Lease}
const keys=['user','session','device','version'] as const
function time(n:number){return Number.isSafeInteger(n)&&n>0&&n<=8640000000000000-offlineLimit}
function sameBinding(l:Binding,b:Binding){
 return keys.every(k=>typeof l[k]==='string'&&l[k].trim()!==''&&l[k]===b[k])
}
// Count even the time spent transporting the server response. Never
// extend the lease because of a slow download or a different time zone.
export function grant(binding:Binding,serverTime:number,requestStarted:number,received:number):Lease{
 if(!sameBinding(binding,binding)||![serverTime,requestStarted,received].every(time)||received<requestStarted||
    received-requestStarted>=offlineLimit)throw Error('유효한 기기와 확인 시각이 필요해요.')
 const {user,session,device,version}=binding
 return {user,session,device,version,checked:serverTime,localStart:requestStarted,seen:received}
}
export function offlineAccess(
 stored:Lease|null|undefined,binding:Binding,now:number,packReady:boolean,revoked:boolean
):LeaseResult{
 if(revoked)return {allowed:false,reason:'refused'}
 if(!stored||![stored.checked,stored.localStart,stored.seen].every(time)||stored.seen<stored.localStart)
  return {allowed:false,reason:'unverified'}
 if(!sameBinding(stored,binding))return {allowed:false,reason:'account'}
 if(!time(now)||now<stored.seen)return {allowed:false,reason:'clock'}
 const remaining=offlineLimit-(now-stored.localStart)
 if(remaining<=0)return {allowed:false,reason:'expired'}
 if(!packReady)return {allowed:false,reason:'incomplete'}
 return {allowed:true,until:stored.checked+offlineLimit,remaining,lease:{...stored,seen:now}}
}
