import {initialProfile,type Profile} from '../domain/model'
import {verify,type LocalSnapshot} from './db'
import {applyPatch,changes,mergeProfiles,same,type Patch} from './merge'

// A WebKit document can disappear before its last asynchronous IndexedDB transaction
// completes. This tab-local copy is a bridge to the next load, never a sync source.
const originalKey='dayling.pending.v1'
// A network delay may open the guest before an account refresh finishes.
// Never consume the account's pending answer while recovering guest work.
const keyFor=(user:string)=>user==='guest'?originalKey+'.guest':originalKey
function migrateGuest(){
 try{
  const raw=sessionStorage.getItem(originalKey)
  if(!raw||JSON.parse(raw)?.user!=='guest')return
  if(!sessionStorage.getItem(keyFor('guest')))sessionStorage.setItem(keyFor('guest'),raw)
  sessionStorage.removeItem(originalKey)
 }catch{/* Do not block the current profile on a legacy draft. */}
}
type Pending={
 user:string
 revision:number
 generation:string
 patch:Patch
 ancestor:Patch
}

const erasedAccounts=new Set<string>()
export function discardAccountDraft(user:string){
 if(user==='guest')return
 erasedAccounts.add(user)
 try{
  migrateGuest()
  const raw=sessionStorage.getItem(originalKey)
  if(raw&&JSON.parse(raw)?.user===user)sessionStorage.removeItem(originalKey)
 }catch{/* Do not remove an unrelated tab draft. */}
}
export function discardPending(user:string='guest'){
 try{sessionStorage.removeItem(keyFor(user))}catch{/* Storage access is optional. */}
}

export function retainPending(user:string,saved:LocalSnapshot,current:Profile){
 if(saved.erased||erasedAccounts.has(user)){discardAccountDraft(user);return}
 if(current===saved.profile){discardPending(user);return}
 try{
  const patch=changes(saved.profile,current)
  if(!Object.keys(patch).length){discardPending(user);return}
  // Only preferences and notes need the old record for a three-way merge.
  const ancestor:Patch={}
  if(patch.prefs)ancestor.prefs=saved.profile.prefs
  if(current.meta!==saved.profile.meta||current.conflicts!==saved.profile.conflicts){
   for(const [k,v] of Object.entries(changes(current,saved.profile))){
    if(k.startsWith('meta/'))ancestor[k]=v
   }
  }
  const value:Pending={user,revision:saved.revision,generation:saved.generation,patch,ancestor}
  sessionStorage.setItem(keyFor(user),JSON.stringify(value))
 }catch{discardPending(user)}
}

export function recoverPending(user:string,saved:LocalSnapshot):Profile{
 const disk=saved.profile
 if(saved.erased||erasedAccounts.has(user)){discardAccountDraft(user);return disk}
 try{
  migrateGuest()
  const raw=sessionStorage.getItem(keyFor(user))
  if(!raw)return disk
  const value:Pending=JSON.parse(raw)
  if(value.user!==user||value.generation!==saved.generation||!Number.isSafeInteger(value.revision)
    ||value.revision<0||value.revision>saved.revision){
   discardPending(user)
   return disk
  }
  const local=applyPatch(disk,value.patch)
  if(same(local,disk)){discardPending(user);return disk}
  if(value.revision===saved.revision)return local
  const ancestor=applyPatch({...initialProfile(),prefs:disk.prefs},value.ancestor)
  const result=verify(mergeProfiles(local,disk,ancestor))
  if(!same(result,disk))return result
 }catch{/* An untrusted or outdated copy must not block opening the verified profile. */}
 discardPending(user)
 return disk
}
