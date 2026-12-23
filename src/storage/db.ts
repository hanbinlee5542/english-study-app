import { openDB } from 'idb'
import { initialProfile, profileSchema, type Profile } from '../domain/model'

const access=()=>openDB('dayling',1,{upgrade(db){
 db.createObjectStore('profiles')
 db.createObjectStore('sync')
}})
let open:ReturnType<typeof access>|undefined
export const db=()=>open??=access()
export const guest='guest'
export function verify(data:unknown):Profile{
 const p=profileSchema.parse(data)
 for(const [id,s] of Object.entries(p.sessions)){
   if(id!==s.id||s.submitted&&p.attempts[s.submitted]?.qid!==s.queue[s.cursor].id)throw new Error('학습 세트의 기록이 일치하지 않아요.')
 }
 for(const [id,m] of Object.entries(p.meta)){
   if(m.custom&&(m.custom.id!==id||!id.startsWith('user-')))throw new Error('단어장 자료의 식별자가 올바르지 않아요.')
 }
 return p
}
export async function readProfile(user:string){
 const raw=await (await db()).get('profiles',user)
 return raw?verify(raw):initialProfile()
}
export async function saveProfile(user:string,p:Profile){
 await (await db()).put('profiles',p,user)
}
export async function removeProfile(user:string){
 const tx=(await db()).transaction(['profiles','sync'],'readwrite')
 await tx.objectStore('profiles').delete(user)
 await tx.objectStore('sync').delete(user)
 await tx.done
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
