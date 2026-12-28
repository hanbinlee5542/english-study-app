import {forStorage,fromStorage} from '../domain/courseRecords'
import { openDB } from 'idb'
import type {SyncStamp} from './merge'
import { initialProfile,uid,type Profile } from '../domain/model'
import {verify} from '../domain/backup'
import {planWrites,unpack,userRange} from './parts'
export {verify}

const access=()=>openDB('dayling',1,{upgrade(db){
 db.createObjectStore('profiles')
 db.createObjectStore('sync')
}})
let open:ReturnType<typeof access>|undefined
export const db=()=>open??=access()
export const guest='guest'
export type LocalHead={revision:number,generation:string,partitioned?:boolean,erased?:boolean}
export type LocalSnapshot=LocalHead&{profile:Profile}
export const headKey=(user:string)=>'local/'+user
export const reminderKey=(user:string)=>'dayling.reminder.'+user
export const emptyHead:LocalHead={revision:0,generation:''}
export async function readLocal(user:string):Promise<LocalSnapshot>{
 const tx=(await db()).transaction(['profiles','sync'],'readonly')
 const [raw,parts,head]=await Promise.all([
  tx.objectStore('profiles').get(user),tx.objectStore('profiles').getAll(userRange(user)),
  tx.objectStore('sync').get(headKey(user)),tx.done
 ])
 return {profile:head?.erased?initialProfile():unpack(raw,parts),...(head??emptyHead)}
}
export async function readProfile(user:string){
 return (await readLocal(user)).profile
}
function openWrite(database:Awaited<ReturnType<typeof db>>){
 return database.transaction(['profiles','sync'],'readwrite')
}
type Store=Pick<ReturnType<ReturnType<typeof openWrite>['objectStore']>,'get'|'getAll'|'put'|'delete'>
export async function readParts(store:Store,user:string){
 const [raw,parts]=await Promise.all([store.get(user),store.getAll(userRange(user))])
 return unpack(raw,parts)
}
export async function writeParts(store:Store,user:string,after:Profile,before?:Profile){
 if(!before){
   // Replace the legacy single document only once all new parts can commit.
   await store.delete(user)
   await store.delete(userRange(user))
 }
 const writes=planWrites(user,after,before)
 await Promise.all(writes.map(async({key,data})=>data?store.put(data,key):store.delete(key)))
}
// A synchronous failure on the second store must also roll back the first one.
export async function writeLocal<T>(run:(tx:ReturnType<typeof openWrite>)=>Promise<T>):Promise<T>{
 const tx=openWrite(await db())
 try{
   const value=await run(tx)
   await tx.done
   return value
 }catch(error){
   try{tx.abort()}catch{/* The browser may have aborted the transaction. */}
   await tx.done.catch(()=>{})
   throw error
 }
}
type CloudHead=Pick<SyncStamp,'revision'|'at'>
const cloudHead=(user:string)=>'cloud/'+user
export async function readStamp(user:string):Promise<SyncStamp|undefined>{
 const tx=(await db()).transaction('sync','readonly')
 const [saved,header,head]=await Promise.all([tx.store.get(user),tx.store.get(cloudHead(user)),tx.store.get(headKey(user)),tx.done])
 if(head?.erased||!saved)return
 return {...saved,base:fromStorage(saved.base),at:header?.revision===saved.revision?header.at:saved.at}
}
export function saveStamp(user:string,value:SyncStamp){
 return writeLocal(async tx=>{
  const store=tx.objectStore('sync')
  if((await store.get(headKey(user)))?.erased)return false
  const previous:CloudHead|undefined=await store.get(cloudHead(user))??await store.get(user)
  // Late responses never roll the reference profile back in another tab.
  if(previous&&(value.revision<previous.revision||value.revision===previous.revision&&previous.at>=value.at))return false
  if(!previous||value.revision!==previous.revision)await store.put({...value,base:forStorage(value.base)},user)
  await store.put({revision:value.revision,at:value.at},cloudHead(user))
  return true
 })
}
export async function replaceLocal(user:string,profile:Profile):Promise<LocalSnapshot>{
 const next=verify(profile)
 const head={generation:uid(),revision:1,partitioned:true}
 await writeLocal(async tx=>{
   if((await tx.objectStore('sync').get(headKey(user)))?.erased)throw Error('이미 삭제한 계정이에요.')
   await writeParts(tx.objectStore('profiles'),user,next)
   await tx.objectStore('sync').put(head,headKey(user))
 })
 return {...head,profile:next}
}
// Only record a cleanup task after the server confirms deletion. This key
// is independent of the sign-in session and contains no mail address or data.
const erasePrefix='erase/'
const accountId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
export async function markErasure(user:string){
 if(!accountId.test(user))throw Error('계정을 확인할 수 없어요.')
 await writeLocal(async tx=>{
  const sync=tx.objectStore('sync')
  await sync.put({generation:uid(),revision:0,erased:true},headKey(user))
  await sync.put(true,erasePrefix+user)
 })
}
export async function pendingErasures(){
 const keys=await (await db()).getAllKeys('sync',IDBKeyRange.bound(erasePrefix,erasePrefix+'\uffff'))
 return keys.map(key=>String(key).slice(erasePrefix.length)).filter(id=>accountId.test(id))
}
export async function removeProfile(user:string,mode?:'confirmed'|'retry'){
 if(mode&&!accountId.test(user))throw Error('계정을 확인할 수 없어요.')
 const removed=await writeLocal(async tx=>{
   // A retry may complete in a different tab. Never reuse an obsolete
   // cleanup request for an unrelated local profile.
   const sync=tx.objectStore('sync')
   if(mode==='retry'&&(await sync.get(erasePrefix+user)!==true||!(await sync.get(headKey(user)))?.erased))return false
   await tx.objectStore('profiles').delete(user)
   await tx.objectStore('profiles').delete(userRange(user))
   await sync.delete(user)
   await sync.delete(cloudHead(user))
   await sync.delete(reminderKey(user))
   if(mode)await sync.delete(erasePrefix+user)
   await sync.put({generation:uid(),revision:0,...(mode?{erased:true}:{})},headKey(user))
   return true
 })
 if(removed)try{localStorage.removeItem(reminderKey(user))}catch{/* Storage may be blocked. */}
}
export function downloadFile(data:BlobPart,name:string,type='application/json'){
 const url=URL.createObjectURL(new Blob([data],{type}))
 const a=document.createElement('a')
 a.href=url
 a.download=name
 document.body.append(a)
 a.click()
 a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),10000)
}
