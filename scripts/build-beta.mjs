import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs'
import {resolve,relative} from 'node:path'
import {loadEnv} from 'vite'
import {release as content} from './content-version.mjs'
import {compile,hash,studyArchive} from './beta-compile.mjs'

const read=path=>readFileSync(path)
const object=path=>JSON.parse(read(path).toString())
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim()
const preview=process.argv.includes('--rehearse')
const scope=process.argv.includes('--all')?'all':'intro'
const commit=git('rev-parse','HEAD')
const paths=['src','scripts','public','content','tests','supabase','package.json','pnpm-lock.yaml','*.config.ts','tsconfig.json','index.html']
const dirty=git('status','--porcelain','--untracked-files=all','--',...paths)
if(dirty&&!preview)throw Error('저장하지 않은 배포 소스가 있어요.')
const version=object('package.json').version
const app=version+'-beta.'+commit.slice(0,8)
for(const name of ['lexicon','lessons']){
 if(object('public/data/'+name+'.json')[name==='lexicon'?'version':'release']!==content)throw Error('자료 버전이 달라요.')
}
const env=loadEnv('production',process.cwd(),'VITE_')
const API=preview?'https://dayling.local-test.invalid':env.VITE_SUPABASE_URL?.replace(/\/$/,'')
const PUBLISHABLE=preview?'sb_publishable_offline_rehearsal':env.VITE_SUPABASE_PUBLISHABLE_KEY
if(!preview&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(API)||!/^sb_publishable_[\da-zA-Z_-]+$/.test(PUBLISHABLE)))throw Error('프로젝트 공개 설정을 확인해 주세요.')
const {archive,files,audit}=await studyArchive(scope,{commit,app,content})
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
const workerHashes=Object.fromEntries(['scripts/beta-worker.ts','src/beta/release.ts'].map(f=>[f,hash(read(f))]))
const environment=hash(JSON.stringify({API,PUBLISHABLE}))
const localid=hash(JSON.stringify({preview,release,digests,workerHashes,environment,audit,files}))
const path='.local/editions/'+localid
mkdirSync(path+'/assets/restricted',{recursive:true})
mkdirSync(path+'/assets/licenses',{recursive:true})
function write(file,value){
 if(existsSync(file)){
  if(hash(read(file))!==hash(value))throw Error('기존 후보와 다릅니다. '+file)
 }else writeFileSync(file,value,{flag:'wx'})
}
for(const [file,body] of Object.entries(assets))write(path+'/assets/'+file,body)
const listing=readdirSync(path+'/assets',{recursive:true,withFileTypes:true})
 .filter(e=>e.isFile()).map(e=>relative(resolve(path+'/assets'),resolve(e.parentPath,e.name)).replaceAll('\\','/')).sort()
if(JSON.stringify(listing)!==JSON.stringify(Object.keys(assets).sort()))throw Error('허용하지 않은 배포 파일')
const manifest={preview,localid,release,digests,files,workerHashes,environment,audit}
write(path+'/manifest.json',JSON.stringify(manifest,null,2))
if(!preview){
 if(git('rev-parse','HEAD')!==commit||git('status','--porcelain','--untracked-files=all','--',...paths))throw Error('빌드 중 소스가 변경됐어요.')
 for(const channel of ['check','beta']){
  const config={
   name:channel,main:'../../../scripts/beta-worker.ts',compatibility_date:'2026-12-01',
   workers_dev:true,preview_urls:false,send_metrics:false,observability:{enabled:false},
   assets:{binding:'ASSETS',directory:'./assets',run_worker_first:true,html_handling:'none',not_found_handling:'none'},
   vars:{CHANNEL:channel,ORIGIN:'https://'+channel+'.dayling-study.workers.dev',API,PUBLISHABLE,RELEASES:[release]}
  }
  write(path+'/'+channel+'.jsonc',JSON.stringify(config,null,2))
 }
}
writeFileSync('.local/'+(preview?'rehearsal':'candidate')+'.json',JSON.stringify({localid,path,release},null,2))
console.log(JSON.stringify({preview,app,content,scope,records:audit.entries,issues:audit.grades.map(r=>r.total-r.complete+r.aliasOpen),size:archive.length,localid}))
