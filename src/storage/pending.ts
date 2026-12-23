import {initialProfile,type Profile} from '../domain/model'
import {verify,type LocalSnapshot} from './db'
import {applyPatch,changes,mergeProfiles,same,type Patch} from './merge'

// A WebKit document can disappear before its last asynchronous IndexedDB transaction
// completes. This tab-local copy is a bridge to the next load, never a sync source.
const key='dayling.pending.v1'
type Pending={
 user:string
 revision:number
 generation:string
 patch:Patch
 ancestor:Patch
}

export function discardPending(){
 try{sessionStorage.removeItem(key)}catch{/* Storage access is optional. */}
}

export function retainPending(user:string,saved:LocalSnapshot,current:Profile){
 if(current===saved.profile){discardPending();return}
 try{
  const patch=changes(saved.profile,current)
  if(!Object.keys(patch).length){discardPending();return}
  // Only preferences and notes need the old record for a three-way merge.
  const ancestor:Patch={}
  if(patch.prefs)ancestor.prefs=saved.profile.prefs
  if(current.meta!==saved.profile.meta||current.conflicts!==saved.profile.conflicts){
   for(const [k,v] of Object.entries(changes(current,saved.profile))){
    if(k.startsWith('meta/'))ancestor[k]=v
   }
  }
  const value:Pending={user,revision:saved.revision,generation:saved.generation,patch,ancestor}
  sessionStorage.setItem(key,JSON.stringify(value))
 }catch{discardPending()}
}

export function recoverPending(user:string,saved:LocalSnapshot):Profile{
 const disk=saved.profile
 try{
  const raw=sessionStorage.getItem(key)
  if(!raw)return disk
  const value:Pending=JSON.parse(raw)
  if(value.user!==user||value.generation!==saved.generation||!Number.isSafeInteger(value.revision)
    ||value.revision<0||value.revision>saved.revision){
   discardPending()
   return disk
  }
  const local=applyPatch(disk,value.patch)
  if(same(local,disk)){discardPending();return disk}
  if(value.revision===saved.revision)return local
  const ancestor=applyPatch({...initialProfile(),prefs:disk.prefs},value.ancestor)
  const result=verify(mergeProfiles(local,disk,ancestor))
  if(!same(result,disk))return result
 }catch{/* An untrusted or outdated copy must not block opening the verified profile. */}
 discardPending()
 return disk
}
