import {openDB,type DBSchema} from 'idb'
import {unzipSync,strFromU8} from 'fflate'
import {offlineAccess,type Binding,type Lease} from './lease'
import {sameRelease,releaseShape,type Release} from './release'
import type {StudyMaterial} from './material'

export type Identity=Omit<Binding,'version'>
export type LocalVersion={release:Release,lease:Lease,bytes:number}
type ArchiveDB=DBSchema&{
 version:{key:'running'|'next',value:LocalVersion}
 files:{key:string,value:ArrayBuffer}
}
const connect=()=>openDB<ArchiveDB>('dayling-packages',1,{upgrade(db){
 db.createObjectStore('version')
 db.createObjectStore('files')
}})
let instance:ReturnType<typeof connect>|undefined
const store=()=>instance??=connect()
const belongs=(lease:Identity,id:Identity)=>lease.user===id.user&&lease.session===id.session&&lease.device===id.device
export function getBinding(who:Identity,version:Release):Binding{return {...who,version:version.id}}
export async function fingerprint(bytes:ArrayBuffer){
 const hash=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
export async function validateFiles(bytes:ArrayBuffer,release:Release){
 if(!releaseShape(release)||!bytes||bytes.byteLength>24*1024*1024||await fingerprint(bytes)!==release.id)
  throw Error('학습 파일을 확인할 수 없어요.')
 const files=unzipSync(new Uint8Array(bytes))
 if(Object.keys(files).sort().join('|')!=='material.json|study.css|study.js|version.json')throw Error('학습 파일 일부가 없어요.')
 const {scope,commit,content,app}=JSON.parse(strFromU8(files['version.json']))
 if(!sameRelease(release,{id:release.id,scope,commit,content,app}))throw Error('파일의 버전이 달라요.')
 const material=JSON.parse(strFromU8(files['material.json'])) as StudyMaterial
 if(!files['study.js'].length||!files['study.css'].length||!material.items.length||material.maxGrade!==(scope==='intro'?2:6))
  throw Error('학습 자료를 확인해 주세요.')
 return {script:files['study.js'],css:strFromU8(files['study.css']),material}
}

export async function versions(who:Identity){
 const tx=(await store()).transaction('version')
 const [running,next]=await Promise.all([tx.store.get('running'),tx.store.get('next')])
 const owned=(entry?:LocalVersion)=>entry&&belongs(entry.lease,who)&&releaseShape(entry.release)?entry:undefined
 return {running:owned(running),next:owned(next)}
}
export async function readVersion(v:LocalVersion){
 const bytes=await (await store()).get('files',v.release.id)
 if(!bytes||bytes.byteLength!==v.bytes)throw Error('저장된 학습 파일이 없어요.')
 return validateFiles(bytes,v.release)
}

// Change the pointer and its bytes in the same transaction. Keep the current
// package intact until all files of the next version pass verification.
export async function saveVersion(entry:LocalVersion,stage:boolean,files?:ArrayBuffer){
 const tx=(await store()).transaction(['version','files'],'readwrite')
 const versions=tx.objectStore('version')
 const archive=tx.objectStore('files')
 const [running,next]=await Promise.all([versions.get('running'),versions.get('next')])
 const id=entry.release.id
 if(files)await archive.put(files,id)
 else if(!await archive.count(id)){tx.abort();await tx.done.catch(()=>{});throw Error('학습 자료 누락')}
 const target=stage?'next':'running'
 const prior=stage?next:running
 if(prior&&belongs(prior.lease,entry.lease)&&prior.release.id===id&&prior.lease.checked>entry.lease.checked){
  await tx.done
  return prior
 }
 await versions.put(entry,target)
 if(!stage)await versions.delete('next')
 for(const key of await archive.getAllKeys())if(key!==id&&(!stage||running?.release.id!==key))await archive.delete(key)
 await tx.done
 return entry
}
export async function forgetPackages(who?:Identity){
 const tx=(await store()).transaction(['version','files'],'readwrite')
 const versions=tx.objectStore('version')
 for(const key of ['running','next'] as const){
  const v=await versions.get(key)
  if(v&&(!who||belongs(v.lease,who))){
   await versions.delete(key)
   await tx.objectStore('files').delete(v.release.id)
  }
 }
 if(!who)await tx.objectStore('files').clear()
 await tx.done
}

// Never overwrite a newer server check from another tab with an older
// observation, even when the tab is being suspended.
export async function observe(v:LocalVersion,now:number){
 const tx=(await store()).transaction('version','readwrite')
 const current=await tx.store.get('running')
 if(!current||!belongs(current.lease,v.lease)||current.release.id!==v.release.id)return
 const result=offlineAccess(current.lease,getBinding(v.lease,v.release),now,true,false)
 if(result.allowed)await tx.store.put({...current,lease:result.lease},'running')
 await tx.done
}
