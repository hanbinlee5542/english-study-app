import {createHash} from 'node:crypto'
import {linkSync,lstatSync,readFileSync} from 'node:fs'
import {basename,join} from 'node:path'

// Only content-addressed audio groups are immutable. Do not link the
// previous release directory, a zip, configuration or an individual clip.
export function linkPack(cache,target,body){
 if(!/^(0|[1-9]\d{0,5})\.bin$/.test(basename(target)))throw Error('음성 묶음 이름을 확인해 주세요.')
 const name=createHash('sha256').update(body).digest('hex')+'.bin'
 const source=join(cache,name)
 if(!lstatSync(source).isFile()||!readFileSync(source).equals(body))throw Error('저장된 음성 묶음이 변경됐어요.')
 // linkSync is exclusive. If the volume cannot link files, leave the
 // existing archive alone and stop instead of copying gigabytes silently.
 linkSync(source,target)
 if(!lstatSync(target).isFile()||!readFileSync(target).equals(body))throw Error('음성 묶음 연결을 확인해 주세요.')
}
