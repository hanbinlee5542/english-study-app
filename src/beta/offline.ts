import {useSyncExternalStore} from 'react'
import {runtime} from './runtime'

const display=window.matchMedia('(display-mode: standalone)')
const subscribe=(fn:()=>void)=>{display.addEventListener('change',fn);return ()=>display.removeEventListener('change',fn)}
export const useStandalone=()=>useSyncExternalStore(subscribe,()=>display.matches||(navigator as Navigator&{standalone?:boolean}).standalone===true)
export const prepareOffline=()=>{}
export const refreshOffline=()=>runtime().check()
export async function canReloadLocally(){return runtime().status().ready}
export function useOffline(){
 const {subscribe,status}=runtime()
 const value=useSyncExternalStore(subscribe,status)
 return {status:value.ready?'ready':!('serviceWorker' in navigator)?'unsupported':'failed',bytes:value.bytes,update:value.update}
}
export function useRecoveryStatus(){
 const {subscribe,status}=runtime()
 const value=useSyncExternalStore(subscribe,status)
 return [value.ready?'ready':'unavailable',()=>void runtime().check()] as const
}
