import {execFileSync} from 'node:child_process'
import {type Area,type Edition} from './beta-impact.ts'
import {planExclusions} from './beta-verification.ts'

// A narrow review is tied to BOTH blob IDs. A later change to the same
// component cannot silently reuse this classification.
const reviewed=new Map<string,Area[]>([
 // iOS-only mic handoff, signal deadlines and Ready. The shared playback
 // function, material, grading and typing paths were checked separately.
 ['src/ui/Speak.tsx cfc79d531443037fc93ad0f141a128745feb1435 8c67e308da0cf0dd707e25a92593745d7a11aed3',['iphoneVoice']],
 ['src/voice.ts 72058828e76d7fa4862200ce18c64da185233ad4 c71987a9e05469872f75c7d300d5e9eff1598266',['iphoneVoice']],
 ['src/media/buffer.ts 61dbd91a4f48bf9c9ae87b6bf7b7db8d8bac5956 62e5c21c9cbd984236468fcbfd133b08b405a03d',['iphoneVoice']],
 // P02 removes only implicit spelling clues, not eligibility, grading or storage.
 ['src/domain/catalog.ts d4275b58c449ff51085fcb2472cd756f8776e459 2071fc3754b5d8576d055cfb9b7a791bf8b20274',['hints']],
 ['src/domain/plan.ts 0377ace0c5f6ccd95a4a6fd8bd66a2a32af6a1ec b2e3164df00bbc097ea17ad68a5d500715891340',['hints']],
 ['src/ui/Study.tsx c659788620ee60be3589b212eca1231f34324e58 de16c2f8f5bd710d2f7664f314e664959e6edb97',['hints']],
 ['src/styles/study.css 5739f7c1aeed1c2f969a784b8dbc5244f3506d1e 0ff4a6ba8e2e103e0402d3e5493448c27ba6faab',['hints']],

 // Stable labels on the letter and audio controls, no grading code changes.
 ['src/ui/Study.tsx c14ff8fddce39d76deb30f596d894f73cd7bd16e c659788620ee60be3589b212eca1231f34324e58',['hints']],
 ['src/styles/study.css 005366398a2a5e54de37790769968453c54e48ec 5739f7c1aeed1c2f969a784b8dbc5244f3506d1e',['hints']],
 // Test-only package label. The active version is checked with the hint.
 ['src/beta/Details.tsx 846a39c7d3e33b51fa736c5cef7ab0f4ae86cb09 0b593a9ca0412f5cf9e5126790f7b5ddc7d32633',[]]
])
export function affectedFile(path:string,before:string,after:string):Area[]{
 const exact=reviewed.get(path+' '+before+' '+after)
 if(exact)return [...exact]
 if(path==='src/domain/hints.ts')return ['hints']
 if(path==='src/ui/Speak.tsx')return ['speech','audio']
 if(path==='src/voice.ts'||path.startsWith('src/media/'))return ['audio','speech','offline']
 if(path==='src/ui/Study.tsx'||path==='src/styles/study.css')return ['study','speech','audio','sync']
 if(path==='src/storage/cloud.ts')return ['auth','sync']
 if(/^src\/storage\/(db|merge|pending|parts|replica|uploads|downloads)\.ts$/.test(path))return ['sync','offline']
 if(/^src\/(?:storage\/offline|beta\/(?:offline|lease|archives))\.ts$/.test(path))return ['offline','auth','sync']
 if(/^src\/domain\/(session|progress|replay|grade|review)\.ts$/.test(path))return ['study','sync']
 if(path.startsWith('src/content/')||path.startsWith('content/'))return ['study','audio','offline']
 return ['all']
}

type Snapshot=Edition&{digests:Record<string,string>,workerHashes:Record<string,string>,files:Record<string,{hash:string}>}
const same=(a:Record<string,string>,b:Record<string,string>)=>
 Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>v===b[k])

// Compare what actually shipped, as well as what was edited. Never include
// the archived fallback in a comparison of the active audio packs.
function inventory(s:Snapshot,audio:boolean){
 const prefix='restricted/'+s.release.id+'/'
 return Object.fromEntries(Object.entries(s.digests)
  .filter(([name])=>audio?name.startsWith(prefix):!name.startsWith('restricted/'))
  .map(([k,v])=>[audio?k.slice(prefix.length):k,v]))
}
// The v1.1 dictionary added a route and a capability bit to the shell. The
// request/verify handlers, recipient, template and email function did not
// change. Limit that review to the exact inspected Git blobs. Do not carry
// over sync, sign-in UI, handset results or the HTTPS checks on this path.
export function reviewedMail(before:Snapshot,after:Snapshot){
 if(before.preview||after.preview||after.environment!==before.environment||
    before.release.commit!=='c4fd4800769a431cae73474bdb627428d42400c2'||after.release.app!=='v1.1.0'||
    after.previous?.localid!==before.localid||after.previous?.plan?.change!=='routine')return false
 const remaining=new Map([
  ['package.json','44c15d6b24de1bbb10bb3febdad6e2a733468698'],
  ['scripts/beta-worker.ts','6eae9a9dba42db77cba805f9648e18c370b44748'],
  ['src/beta/access.ts','4bdda52e7002493c7b759be6e887604617868c2c'],
  ['src/beta/dictionary.ts','6556a69bfd831602af8d92c214f2108bc8cbc3fc'],
  ['src/beta/runtime.ts','acb028a7c2b03d346a0d15eb73c984708b6a76fd']
 ])
 const parts=execFileSync('git',['diff','--raw','--no-abbrev','--no-renames','-z',before.release.commit,after.release.commit,
  '--','package.json','pnpm-lock.yaml','index.html','scripts/beta-worker.ts','scripts/entry-worker.js','src/beta',
  'src/storage/cloud.ts','supabase/functions'],{encoding:'utf8',windowsHide:true}).split('\0')
 for(let i=0;i<parts.length-1;i+=2){
  const path=parts[i+1]
  if(!remaining.has(path)||remaining.get(path)!==parts[i].split(' ')[3])return false
  remaining.delete(path)
 }
 return !remaining.size
}

export function difference(before:Snapshot,after:Snapshot){
 if(reviewedMail(before,after))return ['audio','hints','offline','speech','study','sync'] as Area[]
 const groups=new Set<Area>()
 if(before.preview||after.preview||before.environment!==after.environment||
    !same(before.workerHashes,after.workerHashes)||!same(inventory(before,false),inventory(after,false)))
   return ['all'] as Area[]
 if(!same(inventory(before,true),inventory(after,true))){groups.add('audio');groups.add('offline')}
 if(before.release.content!==after.release.content||before.files['material.json'].hash!==after.files['material.json'].hash){
  groups.add('study');groups.add('audio');groups.add('offline')
 }
 // 'version.json' records the new source commit, not a learning behavior.
 const changedCode=['study.js','study.css'].some(k=>before.files[k].hash!==after.files[k].hash)
 if([before,after].some(s=>Object.keys(s.files).some(k=>!['study.js','study.css','material.json','version.json'].includes(k))))
   return ['all'] as Area[]
 const args=['diff','--raw','--no-abbrev','--find-renames=100%','-z',before.release.commit,after.release.commit,'--',
   'src','scripts','public','content','supabase','package.json','pnpm-lock.yaml','*.config.ts','tsconfig.json','index.html',...planExclusions]
 const tokens=execFileSync('git',args,{encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024}).split('\0')
 let sourceChanged=false
 for(let i=0;i<tokens.length-1;){
  const [oldMode,newMode,oldHash,newHash,status]=tokens[i++].slice(1).split(' ')
  const file=tokens[i++]
  if(status==='R100'){
   const target=tokens[i++]
   // Two historical filenames were aligned to the hosted migration history.
   if(oldHash===newHash&&file.startsWith('supabase/migrations/')&&target.startsWith('supabase/migrations/')&&
      file.replace(/\d{14}_/,'')===target.replace(/\d{14}_/,''))continue
   return ['all'] as Area[]
  }
  if(!['M','A','D'].includes(status)||![oldMode,newMode].every(m=>m==='100644'||m==='000000'))return ['all'] as Area[]
  // Only a version bump is routine. Dependency or build changes are not.
  if(file==='package.json'&&status==='M'){
   const options=(hash:string)=>{
    const parsed=JSON.parse(execFileSync('git',['cat-file','blob',hash],{encoding:'utf8',windowsHide:true}))
    delete parsed.version
    return JSON.stringify(parsed)
   }
   if(options(oldHash)===options(newHash))continue
  }
  if(file.startsWith('src/'))sourceChanged=true
  for(const area of affectedFile(file,oldHash,newHash))groups.add(area)
 }
 if(groups.has('all')||changedCode&&!sourceChanged)return ['all'] as Area[]
 return [...groups].sort()
}
