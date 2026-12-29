import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs'
import {resolve,relative} from 'node:path'
import {loadEnv} from 'vite'
import {release as content} from './content-version.mjs'
import {compile,hash,studyArchive} from './beta-compile.mjs'
import {checkAssetLimit,initialVersion,stableVersion} from './beta-policy.ts'
import {voicePacks} from './voice-pack.mjs'
import {linkPack} from './batch/link-pack.mjs'
import {carryOver,manifestId,workerReleases} from './beta-previous.ts'

const read=path=>readFileSync(path)
const object=path=>JSON.parse(read(path).toString())
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim()
const preview=process.argv.includes('--rehearse')
const scope='all'
const args=process.argv.slice(2)
const linkAudio=args.includes('--link-audio-cache')
const valueOf=args.indexOf('--from')+1
if(args.some((value,n)=>!(valueOf&&n===valueOf)&&!['--all','--rehearse','--from','--hotfix','--replace-trial','--full-audio','--structural','--link-audio-cache'].includes(value))||
   args.length!==new Set(args).size)throw Error('전 등급 정식판 빌드 옵션을 확인해 주세요.')
const from=process.argv.indexOf('--from')
const hotfix=process.argv.includes('--hotfix')
const replacing=process.argv.includes('--replace-trial')
const structural=args.includes('--structural')
if(structural&&(replacing||hotfix||from<0))throw Error('구조 변경은 운영 중인 판본의 일반 업데이트에서만 지정해 주세요.')
if(replacing&&(hotfix||from<0))throw Error('기존 시험판 번호와 교체 옵션을 함께 지정해 주세요.')
if(hotfix&&from<0)throw Error('긴급 수정의 출발 후보가 없어요.')
if(from>=0&&!/^[0-9a-f]{64}$/.test(process.argv[from+1]??''))throw Error('기존 후보 번호가 필요해요.')
const commit=git('rev-parse','HEAD')
const paths=['src','scripts','public','content','tests','supabase','package.json','pnpm-lock.yaml','*.config.ts','tsconfig.json','index.html']
const dirty=git('status','--porcelain','--untracked-files=all','--',...paths)
if(dirty&&!preview)throw Error('저장하지 않은 배포 소스가 있어요.')
const version=object('package.json').version
const app='v'+version
if(!stableVersion(app)||((from<0||replacing)&&app!==initialVersion))
 throw Error('최초 출시는 v1.0.0, 이후에는 더 높은 정식 버전이 필요해요.')
for(const name of ['lexicon','lessons']){
 if(object('public/data/'+name+'.json')[name==='lexicon'?'version':'release']!==content)throw Error('자료 버전이 달라요.')
}
const env=loadEnv('production',process.cwd(),'VITE_')
const API=preview?'https://dayling.local-test.invalid':env.VITE_SUPABASE_URL?.replace(/\/$/,'')
const PUBLISHABLE=preview?'sb_publishable_offline_rehearsal':env.VITE_SUPABASE_PUBLISHABLE_KEY
if(!preview&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(API)||!/^sb_publishable_[\da-zA-Z_-]+$/.test(PUBLISHABLE)))throw Error('프로젝트 공개 설정을 확인해 주세요.')
const {archive,files,audit,audio}=await studyArchive(scope,{commit,app,content},material=>voicePacks(material,preview&&!process.argv.includes('--full-audio')))
const release={id:hash(archive),scope,commit,app,content}
const entry=await compile('src/beta/entry.tsx','entry',scope,[],{
 'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(API),'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify(PUBLISHABLE)
})
const assets={'index.html':read('src/beta/entry.html'),...entry}
for(const file of ['mark.svg','study.svg','apple-touch-icon.png','icon-192.png','icon-512.png','icon-mask.png','manifest.webmanifest','licenses/cmudict.txt','licenses/packages.txt','licenses/pretendard.txt']){
 assets[file]=read('public/'+file)
}
const itemSource=Buffer.from(entry['entry.js']).toString()
const markup=assets['index.html'].toString()
if(!itemSource.includes(API)||!itemSource.includes(PUBLISHABLE)||/words\.bin|lessons\.bin|\.tsv|\/validation\/|\b(?:drill|lesson|phrase):[a-z-]+|sb_secret_[a-zA-Z0-9_-]{12,}|BREVO_/i.test(itemSource+markup))
 throw Error('인증 전 파일 확인 필요')
const inventory=Object.fromEntries(Object.entries(assets).map(([file,data])=>[file==='index.html'?'/':'/'+file,hash(data)]))
const worker=read('scripts/entry-worker.js').toString()
const revision=hash(JSON.stringify(inventory)+worker)
assets['sw.js']=worker.replace('__INVENTORY__',JSON.stringify(inventory)).replace('__REVISION__',JSON.stringify(revision))
assets['restricted/'+release.id+'.zip']=archive
const digests=Object.fromEntries(Object.entries(assets).map(([file,data])=>[file,hash(data)]))
const audioPath='restricted/'+release.id+'/'
for(const [i,group] of audio.files.entries())digests[audioPath+i+'.bin']=group.digest
const workerHashes=Object.fromEntries(['scripts/beta-worker.ts','src/beta/release.ts','src/beta/dictionary.ts','src/media/pack.ts'].map(f=>[f,hash(read(f))]))
const environment=hash(JSON.stringify({API,PUBLISHABLE}))
const prior=from<0?undefined:carryOver(process.argv[from+1],release,environment,preview,
 replacing?'replace-trial':hotfix?object('.local/hotfix.json'):{kind:'update',scope:'all',change:structural?'structural':'routine'})
const previous=prior?.previous,priorTrial=prior?.priorTrial
const fallback=previous??priorTrial
if(previous&&(previous.plan.kind==='hotfix')!==hotfix)throw Error('긴급 수정 계획을 확인해 주세요.')
if(prior)for(const [key,file] of prior.files)digests[key]=file.stamp
const fileCount=Object.keys(digests).length
const localid=manifestId({preview,release,digests,workerHashes,environment,audit,files,previous,priorTrial})
const path='.local/editions/'+localid
mkdirSync(path+'/assets/'+audioPath,{recursive:true})
mkdirSync(path+'/assets/licenses',{recursive:true})
function write(file,value){
 if(file.startsWith(path+'/assets/'))checkAssetLimit(fileCount,Buffer.byteLength(value))
 if(existsSync(file)){
  if(hash(read(file))!==hash(value))throw Error('기존 후보와 다릅니다. '+file)
 }else if(linkAudio&&file.startsWith(path+'/assets/restricted/')&&file.endsWith('.bin')){
  linkPack('.local/voice-groups',file,value)
 }else writeFileSync(file,value,{flag:'wx'})
}
for(const [file,body] of Object.entries(assets))write(path+'/assets/'+file,body)
for(const [n,group] of audio.files.entries()){
 const body=read(group.path)
 if(hash(body)!==group.digest)throw Error('음성 파일 확인 필요')
 write(path+'/assets/'+audioPath+n+'.bin',body)
}
if(prior){
 mkdirSync(path+'/assets/restricted/'+fallback.release.id,{recursive:true})
 for(const [key,file] of prior.files){
  const body=read(file.path)
  if(hash(body)!==file.stamp)throw Error('복구 대상이 변경됐어요.')
  write(path+'/assets/'+key,body)
 }
}
const listing=readdirSync(path+'/assets',{recursive:true,withFileTypes:true})
 .filter(e=>e.isFile()).map(e=>relative(resolve(path+'/assets'),resolve(e.parentPath,e.name)).replaceAll('\\','/')).sort()
if(JSON.stringify(listing)!==JSON.stringify(Object.keys(digests).sort()))throw Error('허용하지 않은 배포 파일')
const manifest={preview,localid,release,digests,files,workerHashes,environment,audit,previous,priorTrial}
write(path+'/manifest.json',JSON.stringify(manifest,null,2))
if(!preview){
 if(git('rev-parse','HEAD')!==commit||git('status','--porcelain','--untracked-files=all','--',...paths))throw Error('빌드 중 소스가 변경됐어요.')
 for(const channel of ['check','beta']){
  const config={
   name:channel,main:'../../../scripts/beta-worker.ts',compatibility_date:'2026-12-01',
   workers_dev:true,preview_urls:false,send_metrics:false,observability:{enabled:false},
   assets:{binding:'ASSETS',directory:'./assets',run_worker_first:true,html_handling:'none',not_found_handling:'none'},
   vars:{CHANNEL:channel,ORIGIN:'https://'+channel+'.dayling-study.workers.dev',API,PUBLISHABLE,RELEASES:workerReleases(manifest,channel)}
  }
  write(path+'/'+channel+'.jsonc',JSON.stringify(config,null,2))
 }
}
writeFileSync('.local/'+(preview?'rehearsal':'candidate')+'.json',JSON.stringify({localid,path,release},null,2))
console.log(JSON.stringify({preview,app,content,scope,previous:previous?.localid,priorTrial:priorTrial?.localid,records:audit.entries,issues:audit.grades.map(r=>r.total-r.complete+r.aliasOpen),size:archive.length,localid}))
