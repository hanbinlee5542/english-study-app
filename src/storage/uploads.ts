import type {Attempt} from '../domain/model'
import type {Patch} from './merge'

// Target the JSON patch itself in UTF-8, leaving the RPC envelope separate.
// A single study set may exceed the target. It must remain readable at every revision.
export const targetPatchBytes=512*1024
type Entry=[string,unknown]
const encoder=new TextEncoder()
const byteLength=(value:unknown)=>encoder.encode(JSON.stringify(value)).byteLength

export function uploadBatches(patch:Patch,limit=targetPatchBytes):Patch[]{
 const entries=Object.entries(patch)
 if(entries.length<2)return [patch]
 const out:Patch[]=[]
 const lessons=new Map<string,Entry[]>()
 let current:Patch={},bytes=2
 function add(group:Entry[]){
  const size=group.reduce((sum,[key,value])=>sum+byteLength(key)+byteLength(value)+2,0)
  if(bytes>2&&bytes+size-1>limit){
   out.push(current)
   current={}
   bytes=2
  }
  for(const [key,value] of group)current[key]=value
  bytes+=size
 }
 // A custom item must be present before a session or answer can reference it.
 // Keep the question queue and all changed answers to it in one transaction.
 for(const entry of entries){
  const [key,value]=entry
  const id=key.startsWith('sessions/')?key.slice('sessions/'.length):
    key.startsWith('attempts/')?(value as Attempt).session:undefined
  if(id===undefined){add([entry]);continue}
  if(!lessons.has(id))lessons.set(id,[])
  lessons.get(id)!.push(entry)
 }
 for(const group of lessons.values())add(group)
 if(!out.length)return [patch]
 out.push(current)
 return out
}
