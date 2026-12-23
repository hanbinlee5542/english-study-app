import { openDB } from 'idb'
import { uid,initialProfile,type Profile } from '../domain/model'
import {verify} from '../domain/backup'
export {verify}

const access=()=>openDB('dayling',1,{upgrade(db){
 db.createObjectStore('profiles')
 db.createObjectStore('sync')
}})
let open:ReturnType<typeof access>|undefined
export const db=()=>open??=access()
export const guest='guest'
export type LocalHead={revision:number,generation:string}
export type LocalSnapshot=LocalHead&{profile:Profile}
export const headKey=(user:string)=>'local/'+user
export const emptyHead:LocalHead={revision:0,generation:''}
export async function readLocal(user:string):Promise<LocalSnapshot>{
 const tx=(await db()).transaction(['profiles','sync'],'readonly')
 const [raw,head]=await Promise.all([
  tx.objectStore('profiles').get(user),tx.objectStore('sync').get(headKey(user))
 ])
 await tx.done
 return {profile:raw?verify(raw):initialProfile(),...(head??emptyHead)}
}
export async function readProfile(user:string){
 return (await readLocal(user)).profile
}
function openWrite(database:Awaited<ReturnType<typeof db>>){
 return database.transaction(['profiles','sync'],'readwrite')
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
export async function replaceLocal(user:string,profile:Profile):Promise<LocalSnapshot>{
 const next=verify(profile)
 const head={generation:uid(),revision:1}
 await writeLocal(async tx=>{
   await tx.objectStore('profiles').put(next,user)
   await tx.objectStore('sync').put(head,headKey(user))
 })
 return {...head,profile:next}
}
export async function removeProfile(user:string){
 await writeLocal(async tx=>{
   await tx.objectStore('profiles').delete(user)
   await tx.objectStore('sync').delete(user)
   await tx.objectStore('sync').put({generation:uid(),revision:0},headKey(user))
 })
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
