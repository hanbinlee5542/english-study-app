import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {unzipSync,zipSync,strToU8} from 'fflate'
import {collectStudy,compile,isolated,hash} from './beta-compile.mjs'

// Exercise a simultaneous selector update without processing any additional
// grade for release. The fixture has zero new lessons, no Worker config,
// and lives outside the candidate directory. It cannot be shipped.
export async function switchFixture(path,manifest){
 const {localid,release}=manifest
 if(release.scope!=='intro')return
 const folder='.local/switch-fixture/'+localid
 try{
  const saved=JSON.parse(readFileSync(folder+'/test.json','utf8'))
  if(saved.id===hash(readFileSync(folder+'/test.zip')))return
 }catch{/* Prepare the isolated fixture below. */}
 const {replacements,audit}=await collectStudy('intro')
 if(audit.dictionaryHash!==manifest.audit.dictionaryHash)throw Error('시험용 사전이 서로 다릅니다.')
 const parts=unzipSync(readFileSync(path+'/assets/restricted/'+release.id+'.zip'))
 const material=JSON.parse(new TextDecoder().decode(parts['material.json']))
 if(material.items.some(i=>i.grade>2||i.senses?.some(s=>s.grade>2)))throw Error('시험 자료 오류')
 material.maxGrade=6
 const descriptor={scope:'all',commit:release.commit,app:'switch-fixture',content:release.content}
 const study=await compile('src/main.tsx','study','all',[isolated(replacements)])
 const bytes=zipSync({...study,'material.json':strToU8(JSON.stringify(material)),
  'version.json':strToU8(JSON.stringify(descriptor))},{level:3,mtime:new Date(2024,0,1)})
 mkdirSync(folder,{recursive:true})
 writeFileSync(folder+'/test.zip',bytes)
 writeFileSync(folder+'/test.json',JSON.stringify({...descriptor,id:hash(bytes)}))
}
