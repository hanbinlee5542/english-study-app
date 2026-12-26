import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {unzipSync,zipSync,strToU8,strFromU8} from 'fflate'
import {hash} from './beta-compile.mjs'

// A former trial is never an eligible recovery target. The first release
// exercises a later all-grade revision using identical course data. For an
// update we test the actual immediately preceding formal release instead.
export async function switchFixture(path,manifest){
 const {localid,release,previous}=manifest
 if(release.scope!=='all')throw Error('전 등급 후보가 필요해요.')
 const folder='.local/switch-fixture/'+localid
 mkdirSync(folder,{recursive:true})
 const prior=previous?.release
 const id=prior?.id??release.id
 const bytes=readFileSync(path+'/assets/restricted/'+id+'.zip')
 if(hash(bytes)!==id||prior&&prior.scope!=='all')throw Error('정식판 복구 대상이 달라요.')
 if(prior){
  writeFileSync(folder+'/test.zip',bytes)
  writeFileSync(folder+'/test.json',JSON.stringify(prior))
  return
 }
 const parts=unzipSync(bytes)
 const material=JSON.parse(strFromU8(parts['material.json']))
 if(material.maxGrade!==6||manifest.audit.grades.length!==7||release.app!=='v1.0.0')throw Error('첫 정식 후보를 확인해 주세요.')
 const descriptor={scope:'all',commit:release.commit,app:'v1.0.1',content:release.content}
 const archive=zipSync({...parts,'version.json':strToU8(JSON.stringify(descriptor))},{level:3,mtime:new Date(2024,0,1)})
 writeFileSync(folder+'/test.zip',archive)
 writeFileSync(folder+'/test.json',JSON.stringify({...descriptor,id:hash(archive)}))
}
