import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {unzipSync,zipSync,strToU8} from 'fflate'
import {collectStudy,compile,isolated,hash,studyArchive} from './beta-compile.mjs'

// For intro releases, only the selectors are simulated. For all-grade
// releases, exercise rollback to a real verified introductory package.
// Neither test fixture has a Worker config or enters a shipping directory.
export async function switchFixture(path,manifest){
 const {localid,release}=manifest
 const folder='.local/switch-fixture/'+localid
 if(manifest.previous){
  // Use the exact archive packaged for rollback, including same-scope hotfixes.
  const prior=manifest.previous.release
  const bytes=readFileSync(path+'/assets/restricted/'+prior.id+'.zip')
  if(hash(bytes)!==prior.id)throw Error('이전 판본의 파일을 확인해 주세요.')
  mkdirSync(folder,{recursive:true})
  writeFileSync(folder+'/test.zip',bytes)
  writeFileSync(folder+'/test.json',JSON.stringify(prior))
  return
 }
 try{
  const saved=JSON.parse(readFileSync(folder+'/test.json','utf8'))
  if(saved.scope===(release.scope==='intro'?'all':'intro')&&saved.id===hash(readFileSync(folder+'/test.zip')))return
 }catch{/* Prepare the isolated fixture below. */}
 if(release.scope==='all'){
  const identity={commit:release.commit,app:'intro-fixture',content:release.content}
  const {archive}=await studyArchive('intro',identity)
  mkdirSync(folder,{recursive:true})
  writeFileSync(folder+'/test.zip',archive)
  writeFileSync(folder+'/test.json',JSON.stringify({...identity,scope:'intro',id:hash(archive)}))
  return
 }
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
