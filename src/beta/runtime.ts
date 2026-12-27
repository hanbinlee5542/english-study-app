import type {SupabaseClient} from '@supabase/supabase-js'
import type {Release,Channel} from './release'
import type {DictionaryReply} from './dictionary'

// The entry and the study bundle share a session through the guarded
// runtime. An optional development endpoint never owns this session.
export const betaAuthKey='dayling.member'

export type DeviceStatus={
 ready:boolean,bytes:number,until:number,update:boolean,connected:boolean,
 admin:boolean,version:Release,channel:Channel,issue?:string,dictionary?:boolean
}
export type AccessRuntime={
 account:{id:string,email:string}
 client:SupabaseClient
 status:()=>DeviceStatus
 subscribe:(listener:()=>void)=>()=>void
 check:()=>Promise<void>
 logout:()=>Promise<void>
 administrator:()=>void
 audio?:(index:number,signal:AbortSignal)=>Promise<Blob|undefined>
 lookup?:(text:string,signal:AbortSignal)=>Promise<DictionaryReply>
 canListen?:()=>boolean
 flush?():Promise<void>
}

declare global{
 var daylingAccess:AccessRuntime|undefined
}
export function runtime(){
 const value=globalThis.daylingAccess
 if(!value)throw Error('접근 권한을 다시 확인해 주세요.')
 return value
}
