// Future updates only. The first release always takes the original eight suites.
import ts from 'typescript'
import {execFileSync} from 'node:child_process'
import {isDeepStrictEqual} from 'node:util'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {archivedRelease} from '../../scripts/beta-previous.ts'
import {planExclusions} from '../../scripts/beta-verification.ts'

export const digest=data=>createHash('sha256').update(data).digest('hex')
export const sortUnique=items=>[...new Set(items)].sort()
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true,maxBuffer:48*1024*1024})
const files=['scope','jobs','material','proof','update','server','verify']
export const policyId=()=>digest(JSON.stringify(files.map(f=>[f,digest(readFileSync(new URL('./'+f+'.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n'))])))
export const weeklyKey=date=>{
 const kst=new Date(new Date(date).getTime()+9*3600_000)
 kst.setUTCDate(kst.getUTCDate()-(kst.getUTCDay()+6)%7)
 return kst.toISOString().slice(0,10)
}

// A label-only change has the same syntax and executable expressions.
// Never treat an identifier, API argument, conditional or event as UI copy.
function withoutLabels(body){
 const file=ts.createSourceFile('screen.tsx',body,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
 if(file.parseDiagnostics.length)return null
 const ranges=[]
 const label=expr=>{
  if(!expr)return
  if(ts.isStringLiteral(expr))ranges.push([expr.getStart(file),expr.end])
  else if(ts.isConditionalExpression(expr)){
   // Only displayed branches are labels. Leave the predicate, handlers,
   // calls and any data flowing through an expression intact.
   label(expr.whenTrue);label(expr.whenFalse)
  }
 }
 function visit(node){
  if(ts.isJsxText(node)&&node.text.trim())ranges.push([node.pos,node.end])
  if(ts.isJsxExpression(node)&&ts.isJsxElement(node.parent))label(node.expression)
  if(ts.isJsxAttribute(node)&&['aria-label','placeholder','title','alt'].includes(node.name.getText(file))&&node.initializer)
   label(ts.isJsxExpression(node.initializer)?node.initializer.expression:node.initializer)
  ts.forEachChild(node,visit)
 }
 visit(file)
 if(!ranges.length)return null
 for(const [start,end] of ranges.reverse())body=body.slice(0,start)+'#'+body.slice(end)
 return body
}
const ui={
 Home:'home',Learn:'learn',Study:'study',Speak:'speech',Feedback:'study',Picture:'study',
 Stats:'stats',Review:'review',Library:'library',Cards:'library',Folders:'library',
 Organize:'library',Import:'library',BookmarkFolder:'library',Comparison:'library',
 Settings:'settings',Reminders:'reminders',Cloud:'cloud-copy',
 entry:'login',Admin:'invites',Details:'settings'
}
const design={
 home:['home'],study:['study','hints','speech'],stats:['stats'],settings:['settings','reminders','cloud-copy'],
 library:['library'],entry:['login','invites'],pages:['learn','review','library'],base:['shared']
}
const logic={
 hints:['hints'],suggestions:['learn'],recommendation:['home','learn'],comparison:['library'],
 catalog:['study'],blank:['study'],search:['library','learn'],selection:['learn','study'],
 report:['stats'],player:['audio','library'],reminders:['reminders']
}
const wide=why=>({kind:'full',areas:[],why})
const match=(kind,...areas)=>({kind,areas,why:kind+' · '+areas.join(', ')})
const coreChange=(a,b)=>/(?:\b(?:storage|localStorage|indexedDB|sync|sessionStorage|fetch|upload|cookie|personal_id|persist|supabase|auth|permissions|accessToken)\b|\b(?:save|delete|reset|write|backup|restore|login|logout|authenticate|revoke|grant|synchronize)\w*\s*\()/i.test(changedLines(a,b))
function hintsOnly(s){
 const start=s.indexOf('function hintLabel('), end=s.indexOf('function AssessmentResult(',start+1)
 if(start<0||end<0)return null
 return s.slice(0,start)+s.slice(end)
}
export function classify(path,a='',b=''){
 if(/^(docs\/.*\.md|[^/]+\.md)$/.test(path))return match('문서')
 if(path==='package.json'){
  try{
   const before=JSON.parse(a),after=JSON.parse(b)
   delete before.version;delete after.version
   if(isDeepStrictEqual(before,after))return match('버전 표기')
  }catch{}
  return wide('의존성 또는 빌드 변경')
 }
 if(path==='scripts/content-version.mjs'&&[a,b].every(t=>/^export const release='[0-9.]+'\s*$/m.test(t))&&
    a.replace(/'[0-9.]+'/,"''")===b.replace(/'[0-9.]+'/,"''"))return match('자료판','material')
 const css=path.match(/^src\/(?:styles|beta)\/(\w+)\.css$/)?.[1]
 if(css&&Object.hasOwn(design,css)){
  if(css==='study'&&a!==b&&a&&b){
   const strip=s=>s.replace(/^[ \t]*\.hint-(?:label|box)[^{}\n]*\{[^{}]*\}/gm,'')
   if(strip(a)===strip(b))return match('디자인','hints')
  }
  return match('디자인',...design[css])
 }
 const screen=path.match(/^src\/(?:ui|beta)\/(\w+)\.tsx$/)?.[1]
 if(screen&&Object.hasOwn(ui,screen)){
  const hidden=withoutLabels(a),hint=screen==='Study'&&hintsOnly(a)&&hintsOnly(a)===hintsOnly(b)
  if(hidden!==null&&hidden===withoutLabels(b)&&a!==b)return match('화면 문구',hint?'hints':ui[screen])
  if(/^(entry|Admin|Cloud|Settings|Details|Import)$/.test(screen))return wide('인증·설정·기록에 연결된 동작')
  if(coreChange(a,b))return wide('공유 기록 또는 통신')
  if(hint)return match('개별 기능','hints')
  if(screen==='Study')return wide('공통 학습과 채점 상태')
  return match('개별 기능',ui[screen])
 }
 const domain=path.match(/^src\/domain\/(\w+)\.ts$/)?.[1]
 if(domain&&Object.hasOwn(logic,domain))return coreChange(a,b)?wide('공유 기록 또는 통신'):match('개별 기능',...logic[domain])
 if(/^(?:content|src\/content)\/.*\.(txt|tsv|csv|json)$/.test(path)||
   /^public\/data\/(?:lexicon\.json|lessons\.json|words\.tsv)$/.test(path))return match('학습 자료','material')
 const test=path.match(/^tests\/(hints|voice|media|learning|report|library|suggestions|subtopics|player|contextVoice|organize)\.test\.ts$/)?.[1]
 if(test){
  const affected={hints:'hints',voice:'audio',media:'audio',player:'audio',contextVoice:'audio',learning:'study',report:'stats',library:'library',organize:'library',suggestions:'learn',subtopics:'learn'}
  return match('관련 시험',affected[test])
 }
 if(/^src\/media\/(lines|pronunciation)\.ts$/.test(path))return match('발음','audio')
 return wide('핵심 동작 또는 영향 미확정')
}

function changedLines(a,b){
 const x=new Set(a.split('\n')),y=new Set(b.split('\n'))
 return [...[...x].filter(l=>!y.has(l)),...[...y].filter(l=>!x.has(l))].join('\n')
}
function inventory(s,voice){
 const p='restricted/'+s.release.id+'/'
 return Object.fromEntries(Object.entries(s.digests).filter(([k])=>voice?k.startsWith(p):!k.startsWith('restricted/'))
   .map(([k,v])=>[voice?k.slice(p.length):k,v]))
}
// The cache revision is generated from the public entry inventory. Rebuild
// the expected bytes for both sides, so an unrelated Worker edit stays full.
export function entryCacheHash(files){
 const worker=readFileSync('scripts/entry-worker.js','utf8')
 const manifest=JSON.stringify(Object.fromEntries(Object.entries(files)
   .filter(([k])=>k!=='sw.js').map(([k,v])=>[k==='index.html'?'/':'/'+k,v])))
 const revision=digest(manifest+worker)
 return digest(worker.replace('__INVENTORY__',manifest).replace('__REVISION__',JSON.stringify(revision)))
}
export function publicChanges(pub,now,entries){
 const result=[]
 const labels=entries.filter(e=>['src/beta/entry.tsx','src/beta/Admin.tsx'].includes(e.path)&&e.kind==='화면 문구')
 const style=entries.some(e=>e.path==='src/beta/entry.css'&&e.kind==='디자인')
 for(const k of new Set([...Object.keys(pub),...Object.keys(now)])){
  if(pub[k]===now[k]||k==='sw.js')continue
  const ranges=k==='entry.js'?labels.flatMap(e=>e.areas):k==='entry.css'&&style?design.entry:[]
  result.push({path:'public/'+k,before:pub[k],after:now[k],...(
   ranges.length&&pub[k]&&now[k]?match('로그인 화면',...sortUnique(ranges)):wide('공개 파일 변경'))})
 }
 if(pub['sw.js']!==now['sw.js']||result.length){
  const valid=result.length&&result.every(r=>r.kind!=='full')&&pub['sw.js']===entryCacheHash(pub)&&now['sw.js']===entryCacheHash(now)
  result.push({path:'public/sw.js',before:pub['sw.js'],after:now['sw.js'],
   ...(valid?match('로그인 화면 파일 목록',...sortUnique(result.flatMap(e=>e.areas))):wide('공개 파일 캐시 변경'))})
 }
 return result
}
// Use the reviewed previous release, never the current working tree as a baseline.
export function changes(old,next){
 const args=['diff','--raw','--no-abbrev','--no-renames','-z',old.release.commit,next.release.commit,'--',
  'src','scripts','tests','public','supabase','content','package.json','pnpm-lock.yaml','*.config.ts','tsconfig.json','index.html',...planExclusions]
 const raw=git(...args).split('\0')
 const entries=[]
 const blob=h=>/^0+$/.test(h)?'':git('cat-file','blob',h)
 for(let n=0;n<raw.length-1;n+=2){
  const [, ,before,after,status]=raw[n].slice(1).split(' '),path=raw[n+1]
  const unknown=!['M','A','D'].includes(status)||!/^:(?:100644|000000) (?:100644|000000) /.test(raw[n])
  const source=/\.(?:ts|tsx|css|mjs)$/.test(path)||path==='package.json'
  const result=unknown?wide('경로 변경'):classify(path,source?blob(before):'',source?blob(after):'')
  entries.push({path,before,after,...result})
 }
 const file=(name,a,b,group)=>{if(!isDeepStrictEqual(a,b))entries.push({path:name,before:digest(JSON.stringify(a)),after:digest(JSON.stringify(b)),...group})}
 file('worker',old.workerHashes,next.workerHashes,wide('접근 규칙'))
 file('voice',inventory(old,true),inventory(next,true),match('발음','audio'))
 file('material',old.files['material.json'].hash,next.files['material.json'].hash,match('학습 자료','material'))
 entries.push(...publicChanges(inventory(old,false),inventory(next,false),entries))
 if(['study.js','study.css'].some(k=>old.files[k].hash!==next.files[k].hash)&&!entries.some(r=>r.path.startsWith('src/')))
    entries.push({path:'study',...wide('앱 파일의 변경 원인 미확정')})
 return entries
}
export function decide({first,reason,entries,weekly=false,covered=false,weeklyDone=false,major=false}){
 if(covered)return {mode:'covered',why:'같은 후보와 검사 계획의 전체 검사 통과',areas:[]}
 if(first)return {mode:'full',why:'최초 정식 출시',areas:[]}
 if(!entries.length||entries.every(e=>e.kind==='문서'))return {mode:'docs',why:'앱 변경 없음',areas:[]}
 const areas=sortUnique(entries.flatMap(e=>e.areas))
 const blocker=entries.find(e=>e.kind==='full')
 if(major||['security','lost-progress','blocked-study'].includes(reason)||blocker||areas.length===0||areas.includes('shared'))
  return {mode:'full',why:blocker?.why??'핵심·공통 또는 대규모 변경',areas}
 if(weekly&&!weeklyDone)return {mode:'full',why:'이번 주 누적 변경',areas}
 return {mode:'focused',why:weekly?'이번 주 누적 검사 완료':'변경한 부분과 연결된 사용처',areas}
}
export function inspect(c){
 const prior=c.source.previous
 if(!prior)return {first:true,entries:[]}
 const {old,folder}=archivedRelease(prior.localid,c.source.environment,false)
 if(!isDeepStrictEqual(old.release,prior.release)||old.release.scope!=='all')throw Error('직전 정식판 불일치')
 const entries=changes(old,c.source)
 const next=c.release.app.slice(1).split('.')[0],previous=old.release.app.slice(1).split('.')[0]
 return {entries,reason:prior.plan.reason,first:false,major:next!==previous||prior.plan.change==='structural',old,folder}
}
