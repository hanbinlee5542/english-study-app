import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {createHash} from 'node:crypto'
import {identicalLoginFiles,reviewedMaterialChanges} from './material-review.mjs'

const old='2026.12.28.306',next='2026.12.30.307'
const source=v=>"// The word and sentence packs form one offline release.\nexport const release='"+v+"'\n"
const read=id=>source(id==='before'?old:next)
const files=[['scripts/content-version.mjs','before','after','M'],['public/data/lessons.json','a','b','M']]
test('require a pure content version and generated material, deny executable changes outside the complete review',()=>{
 const decide=changes=>reviewedMaterialChanges(changes,old,next,read)
 assert.ok(decide(files))
 for(const changes of [[],files.slice(1),files.slice(0,1),[...files,...files]])assert.ok(!decide(changes))
 assert.ok(!reviewedMaterialChanges(files,old,old,read))
 assert.ok(!reviewedMaterialChanges(files,old,next,id=>read(id)+'import "./other.mjs"\n'))
 for(const file of ['supabase/functions/dayling-code/index.ts','scripts/beta-worker.ts','ops/other.mjs',
  'public/index.html','scripts/beta-compile.mjs','scripts/build-beta.mjs','scripts/batch/issue.mjs',
  'scripts/check-course-update.mjs','src/ui/Cloud.tsx','public/data/another.js','public/data/../index.html']){
  assert.ok(!decide([...files,[file,'before','after','M']]),file)
 }
 for(const status of ['D','A'])assert.ok(!decide([files[0],['public/data/lessons.json','a','b',status]]))
 assert.ok(!decide([...files,['scripts/build-beta.mjs','ea18d4d5dd9323cba946a2224f3d2dd9089e3097','d2f735ab65f9a511bd0d4947ea1a9772de85031a','M']]))
})

test('recheck the installed shell bytes in both archives including the service worker and reject extra code',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dayling-mail-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const hash=v=>createHash('sha256').update(v).digest('hex')
 const files=['index.html','entry.js','entry.css','sw.js','manifest.webmanifest','mark.svg','study.svg',
   'apple-touch-icon.png','icon-192.png','icon-512.png','icon-mask.png','licenses/cmudict.txt','licenses/packages.txt','licenses/pretendard.txt']
 function build(label){
  const localid=hash(label),digests={}
  for(const file of files){
   const path=join(dir,localid,'assets',file)
   mkdirSync(dirname(path),{recursive:true})
   writeFileSync(path,file)
   digests[file]=hash(file)
  }
  const payload=Object.fromEntries(['study.js','study.css','version.json','material.json'].map(n=>[n,{hash:hash(n+label)}]))
  return {localid,files:payload,digests}
 }
 const a=build('old'),b=build('next')
 const passes=()=>identicalLoginFiles(a,b,dir)
 assert.ok(passes())
 for(const release of [a,b]){
  for(const asset of files){
   const path=join(dir,release.localid,'assets',asset)
   writeFileSync(path,'modified')
   assert.ok(!passes(),asset)
   writeFileSync(path,asset)
  }
  release.digests['more.js']=hash('more')
  assert.ok(!passes())
  delete release.digests['more.js']
  release.files['more.js']={hash:hash('more')}
  assert.ok(!passes())
  delete release.files['more.js']
  assert.ok(passes())
 }
})

test('accept only the full 307 to 308 offline tool review for this version pair',()=>{
 const updated='2026.12.30.308'
 const changes=[
  ['scripts/batch/level-audit.mjs','7fa6911c88a2df4e622d20d31d31b0372209dd0c','7b6a0f56e5c5a931b710863d314444e3ac3a5403','M'],
  ['scripts/check-course-update.mjs','982130e490320b9cd7a9a03dad1872050898340d','c99b0f5654e98a566358bac98aaacd7a5bd212ae','M'],
  ['scripts/connected-reading.mjs','b1cc7651b746d8f59dc2bc53641654631fa2c03b','5d589e5ecd23d12d07736cf6e08576ccb3e66adc','M'],
  ['scripts/english-speech.mjs','a8657d5391e646e2e344afdbdf886b199a382333','3762de149e37bc92a3e9f0fe6a15f020e66f2d71','M'],
  ['scripts/isolated-reading.ts','748bff425b10e231a6da7c86b2ad548233404e30','22b3db69d416012228a8c5d7f8e992c28f0afb10','M'],
  ['scripts/lexicon.mjs','8398052f3197c7f082d619bd70cbcf026cf31267','aeb07663174357bf938c8b4ab57493b5934117ce','M']
 ]
 const decide=rows=>reviewedMaterialChanges([...files,...rows],next,updated,id=>source(id==='before'?next:updated))
 assert.ok(decide(changes))
 assert.ok(!decide(changes.slice(1)))
 assert.ok(!decide([...changes.slice(1),[changes[0][0],changes[0][1],'f'.repeat(40),'M']]))
 assert.ok(!decide([...changes,['scripts/build-beta.mjs','ea18d4d5dd9323cba946a2224f3d2dd9089e3097','d2f735ab65f9a511bd0d4947ea1a9772de85031a','M']]))
 assert.ok(!reviewedMaterialChanges([...files,...changes],old,next,read))
})
