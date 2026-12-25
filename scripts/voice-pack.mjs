import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {voiceEvidence} from './voice-evidence.ts'
import {catalog,clipPath,voiceCache} from './voice-catalog.mjs'
import {tracksPerFile,headerBytes,maxTrackBytes,packTrack} from '../src/media/pack.ts'

export function groupTracks(tracks){
 if(tracks.length>tracksPerFile)throw Error('음성 파일 수 초과')
 const header=Buffer.alloc(headerBytes)
 let offset=headerBytes
 for(let i=0;i<=tracksPerFile;i++){
  header.writeUInt32BE(offset,i*4)
  const bytes=tracks[i]
  if(!bytes)continue
  if(bytes.length<4||bytes.length>maxTrackBytes)throw Error('음성 파일 길이 확인 필요')
  offset+=bytes.length
 }
 const buffer=Buffer.concat([header,...tracks],offset)
 const data=buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength)
 for(const [i,clip] of tracks.entries()){
  const sample=packTrack(data,i)
  if(!sample||!clip.equals(new Uint8Array(sample)))throw Error('음성 파일 복원 실패')
 }
 return buffer
}

// Stream groups to a separate operator cache. Only the selected course's
// files are copied to the immutable candidate. Rehearsals may use a prefix.
export async function voicePacks(material,preview){
 const uses=[]
 const entries=await catalog(material,uses)
 const files=[]
 const scope=material.maxGrade===2?'intro':'all'
 const verification=voiceCache+'/'+scope+'-verify.json'
 const evidence=preview?null:voiceEvidence(existsSync(verification)&&JSON.parse(readFileSync(verification)),entries.length)
 const build=createHash('sha256')
 const directory='.local/voice-groups'
 mkdirSync(directory,{recursive:true})
 const count=preview&&!entries.slice(0,tracksPerFile).every(([id])=>existsSync(clipPath(id)))?1:
  preview?Math.min(tracksPerFile,entries.length):entries.length
 for(let base=0;base<count;base+=tracksPerFile){
  const next=entries.slice(base,Math.min(base+tracksPerFile,count))
  const tracks=next.map(([id])=>{
   if(preview&&count===1)return readFileSync('src/media/preview.mp3')
   const file=clipPath(id)
   if(!existsSync(file))throw Error('미디어 음성을 먼저 준비해 주세요. '+id)
   const clip=readFileSync(file)
   evidence?.add(id,clip)
   return clip
  })
  const bytes=groupTracks(tracks)
  const digest=createHash('sha256').update(bytes).digest('hex')
  const path=directory+'/'+digest+'.bin'
  if(!existsSync(path))writeFileSync(path,bytes,{flag:'wx'})
  else if(!readFileSync(path).equals(bytes))throw Error('저장된 음성 묶음이 손상됐어요. '+path)
  files.push({path,digest})
  build.update(digest)
 }
 evidence?.finish()
 return {files,info:{count,digest:build.digest('hex'),uses}}
}
