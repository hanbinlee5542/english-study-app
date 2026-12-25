// Operator-only, explicit preparation. No calls to a hosted synthesis API.
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {dirname} from 'node:path'

for(const kind of ['voice','ipa']){
 const model=JSON.parse(readFileSync(new URL('./'+kind+'-model.json',import.meta.url)))
 const root='.local/'+kind+'-model/'
 for(const [name,expected] of Object.entries(model.files)){
  const path=root+name
  if(!existsSync(path)){
   const remote='https://huggingface.co/'+model.source+'/resolve/'+model.rev+'/'+name
   const response=await fetch(remote,{signal:AbortSignal.timeout(240000)})
   if(!response.ok)throw Error(name+' '+response.status)
   const buffer=new Uint8Array(await response.arrayBuffer())
   if(createHash('sha256').update(buffer).digest('hex')!==expected)throw Error(name+' 다운로드 확인 필요')
   mkdirSync(dirname(path),{recursive:true})
   writeFileSync(path,buffer,{flag:'wx'})
  }
  if(createHash('sha256').update(readFileSync(path)).digest('hex')!==expected)throw Error(name+' 음성 모델 확인 필요')
  console.log('확인',name)
 }
}
