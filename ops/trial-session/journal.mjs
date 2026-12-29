import {existsSync,lstatSync,readFileSync,mkdirSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {hash} from '../../scripts/beta-candidate.mjs'
import {requireThat,fingerprint} from './vault.mjs'

// Records contain aggregate counts and release evidence only, never sessions.
// An interrupted write is either invisible or a complete, checked record.
export function journal(folder,id){
 requireThat(fingerprint.test(id)&&folder==='.local/editions/'+id+'/results','journal')
 const base=folder+'/trial-session'
 const file=key=>{
  requireThat(['mail','inbox','progress','pair','approval','postflight'].includes(key),'journal')
  for(const path of ['.local','.local/editions','.local/editions/'+id,folder,base]){
   if(existsSync(path))requireThat(lstatSync(path).isDirectory(),'journal')
  }
  return base+'/'+key+'.json'
 }
 const get=key=>{
  const name=file(key)
  if(!existsSync(name))return null
  requireThat(lstatSync(name).isFile()&&lstatSync(name).size<32768,'journal')
  const entry=JSON.parse(readFileSync(name,'utf8'))
  requireThat(entry.candidate===id&&entry.name===key&&entry.check===hash(JSON.stringify(entry.payload)),'journal')
  return entry.payload
 }
 const set=(name,payload)=>{
  const target=file(name),temporary=base+'/'+randomUUID()+'.pending'
  if(!existsSync(base))mkdirSync(base,{recursive:true})
  if(existsSync(target)&&name!=='progress'&&name!=='inbox'){
   requireThat(isDeepStrictEqual(get(name),payload),'existing-proof')
   return
  }
  try{
   const data=JSON.stringify(payload)
   requireThat(data.length<30000&&!/(@|bearer |access_token|refresh_token|sb_publishable_|"cookie"|"password"|"secret")/i.test(data),'journal')
   writeFileSync(temporary,JSON.stringify({candidate:id,name,payload,check:hash(data)}),{flag:'wx',flush:true})
   renameSync(temporary,target)
  }finally{if(existsSync(temporary))unlinkSync(temporary)}
  requireThat(isDeepStrictEqual(get(name),payload),'journal')
 }
 return {get,set}
}
