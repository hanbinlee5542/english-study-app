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
