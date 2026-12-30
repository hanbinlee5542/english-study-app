import {createHash} from 'node:crypto'
import {lstatSync,readFileSync} from 'node:fs'
import {join} from 'node:path'

// Offline material work can change files outside content/. Review executable
// changes as an entire set. The two columns are the original and inspected
// Git blob IDs, not a release ID or a substitute for delivery evidence.
// The serializer change below only hard-links verified restricted audio
// groups. The login shell, compiler, API route and Worker have no exception.
const added='0'.repeat(40)
const introTools=new Map([
 ['scripts/batch/assemble.py',['dfd52d7fad59f7a610ac54a84bb4a9e90b00c74c','e5853c7c8c4ab6de0f6b08d9569cbe8a0c27b9e0']],
 ['scripts/batch/clip-plan.mjs',['5c9dac11ac22737cdf3185f8d44d2fc674af0499','7b222ec1dfc36c2d34c48d3971c4479a770e268a']],
 ['scripts/batch/example_clips.py',[added,'647cd7f242387003afe37a71aa81171c0dbee53b']],
 ['scripts/batch/guard.py',['d3d61f81efbe6c6584f452ff40ffd8cd0024c832','96de8442ce45b72604bdc3405b62cc12945288a6']],
 ['scripts/batch/issue.mjs',['90195071503321c1a38d960b4d70ca30d98e928b','b6e4569aa65b3b0a7fa92cbc137e862801c67549']],
 ['scripts/batch/link-pack.mjs',[added,'057137661343422f23a057c366db8b5527d687da']],
 ['scripts/build-beta.mjs',['ea18d4d5dd9323cba946a2224f3d2dd9089e3097','d2f735ab65f9a511bd0d4947ea1a9772de85031a']],
 ['scripts/check-course-update.mjs',[added,'982130e490320b9cd7a9a03dad1872050898340d']],
 ['scripts/connected-reading.mjs',['b1fca25bdc2ef2b2fe594bba9793114dcad6b6f6','b1cc7651b746d8f59dc2bc53641654631fa2c03b']],
 ['scripts/isolated-reading.ts',['ca9a141da6f78838dc6aeed46d78dff4a352f4c2','748bff425b10e231a6da7c86b2ad548233404e30']],
 ['scripts/lessons.mjs',['cf8ca13f4eb9ae6d13e3b0ed78f5e0a74ba693e8','5b2a65513344d5c4816078eaaea7fca9bf28267d']]
])
// 307 -> 308. Only vocabulary placement, pronunciation and offline migration checks.
const recallTools=new Map([
 ['scripts/batch/level-audit.mjs',['7fa6911c88a2df4e622d20d31d31b0372209dd0c','7b6a0f56e5c5a931b710863d314444e3ac3a5403']],
 ['scripts/check-course-update.mjs',['982130e490320b9cd7a9a03dad1872050898340d','c99b0f5654e98a566358bac98aaacd7a5bd212ae']],
 ['scripts/connected-reading.mjs',['b1cc7651b746d8f59dc2bc53641654631fa2c03b','5d589e5ecd23d12d07736cf6e08576ccb3e66adc']],
 ['scripts/english-speech.mjs',['a8657d5391e646e2e344afdbdf886b199a382333','3762de149e37bc92a3e9f0fe6a15f020e66f2d71']],
 ['scripts/isolated-reading.ts',['748bff425b10e231a6da7c86b2ad548233404e30','22b3db69d416012228a8c5d7f8e992c28f0afb10']],
 ['scripts/lexicon.mjs',['8398052f3197c7f082d619bd70cbcf026cf31267','aeb07663174357bf938c8b4ab57493b5934117ce']]
])
const dataFiles=new Set(['public/data/lexicon.json','public/data/words.tsv','public/data/lessons.json'])
const releaseFile='scripts/content-version.mjs'
const publicFiles=['index.html','entry.js','entry.css','sw.js','manifest.webmanifest','mark.svg','study.svg',
 'apple-touch-icon.png','icon-192.png','icon-512.png','icon-mask.png','licenses/cmudict.txt','licenses/packages.txt','licenses/pretendard.txt']
const restricted=['material.json','study.css','study.js','version.json']
const sha=b=>createHash('sha256').update(b).digest('hex')

function versionSource(stamp){
 return "// The word and sentence packs form one offline release.\nexport const release='"+stamp+"'\n"
}
export function reviewedMaterialChanges(rows,previous,next,readVersion){
 if(previous===next||![previous,next].every(v=>/^\d{4}\.\d\d\.\d\d\.\d+$/.test(v)))return false
 const tools=previous==='2026.12.30.307'&&next==='2026.12.30.308'?recallTools:
  previous==='2026.12.28.306'&&next==='2026.12.30.307'?introTools:new Map()
 const seen=new Set()
 let count=0
 for(const [file,from,to,status]of rows){
  if(seen.has(file))return false
  seen.add(file)
  if(file===releaseFile){
   if(status!=='M'||readVersion(from)!==versionSource(previous)||readVersion(to)!==versionSource(next))return false
  }else if(dataFiles.has(file)){
   if(status!=='M')return false
  }else{
   const pair=tools.get(file)
   if(!pair||pair[0]!==from||pair[1]!==to||status!==(from===added?'A':'M'))return false
   count++
  }
 }
 return seen.has(releaseFile)&&[...dataFiles].some(path=>seen.has(path))&&(count===0||count===tools.size)
}

// Compare bytes in BOTH archives. A matching manifest alone cannot attest to
// the deployed login application. The caller also checks Worker/config hashes,
// database functions, Edge Function revision and the original mailbox receipt.
export function identicalLoginFiles(old,next,root='.local/editions'){
 for(const source of [old,next]){
  if(!/^[a-f0-9]{64}$/.test(source.localid)||Object.keys(source.files).length!==restricted.length||
    !restricted.every(k=>source.files[k]?.hash)||Object.keys(source.digests).filter(k=>!k.startsWith('restricted/')).length!==publicFiles.length)return false
  for(const name of publicFiles){
   const path=join(root,source.localid,'assets',name)
   if(!source.digests[name]||old.digests[name]!==next.digests[name]||!lstatSync(path).isFile()||
     sha(readFileSync(path))!==source.digests[name])return false
  }
 }
 return true
}
