// Export the actual application views, not a second parser for lesson sources.
import {createServer} from 'vite'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const sha = data=>createHash('sha256').update(data).digest('hex')
export async function snapshot(folder,prior,links=false){
 if(!/^\.local\/[\w/-]+$/.test(folder))throw Error('Use a project-local output directory')
 let previous
 if(prior){
  if(!/^\.local\/[\w/-]+$/.test(prior))throw Error('Invalid reference')
  const info=JSON.parse(readFileSync(prior+'/input.json','utf8'))
  const raw=readFileSync(prior+'/catalog.json')
  if(info.sha256!==sha(raw)||info.pending||info.orphaned)throw Error('Reference is not verified')
  previous=new Map(JSON.parse(raw).rows.map(row=>[row.id,row]))
 }
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  appType:'custom',optimizeDeps:{noDiscovery:true},logLevel:'warn'})
 try {
  const mod=path=>server.ssrLoadModule('/'+path+'.ts')
  const {baseItems,loadLexicon,loadLessons}=await mod('src/content/bank')
  const {decodeTextPack,decodeLessons}=await mod('src/content/lessons')
  const {receipts,materialState,contentStamp,unitKey}=await mod('src/domain/validation')
  const {inSense,recordedItem}=await mod('src/domain/senses')
  const {editionOf}=await mod('src/domain/editions')
  const {evidenceStamp,evidenceFields,countUnique}=await mod('tests/validationEvidence')
  const {normalize,check,solutions}=await mod('src/domain/grade')
  const {spellingPrompt}=await mod('src/domain/p02')
  const {default:rules}=await mod('src/content/p02Rows')
  loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
  loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
  const items=baseItems.flatMap(i=>(i.senses??[i]).map(s=>inSense(i,s.ko)))
  const entries=new Map(items.map(i=>[unitKey(i),i]))
  const aliases=countUnique(items)
  const headwords=new Map(baseItems.map(i=>[i.id,i]))
  if(entries.size!==items.length||baseItems.length!==headwords.size)throw Error('Repeated study ID')
  const evidence=new Map(), records=new Map()
  for(const [id,r] of receipts){
   if(records.has(r.batch))continue
   const rows=readFileSync('content/evidence/'+r.batch+'.txt','utf8').split(/\r?\n/).filter(Boolean)
   for(const row of rows){
    const i=row.lastIndexOf('|'), key=row.slice(0,i)
    if(i<1||evidence.has(key))throw Error('Invalid linked receipt '+id+' '+key)
    evidence.set(key,{stamp:row.slice(i+1),batch:r.batch})
   }
   records.set(r.batch,rows.length)
  }
  const ruleKeys=new Set()
  for(const [id,gloss,en] of rules){
   const key=id+'|'+gloss
   const current=entries.get(key)??entries.get(id+'|')
   if(ruleKeys.has(key)||current?.en!==en||current?.ko!==gloss)throw Error('Invalid answer revision '+key)
   ruleKeys.add(key)
  }
  const traces=[]
  const encode=fields=>createHash('sha256').update(JSON.stringify(fields)).digest('base64url').slice(0,16)
  const before=entry=>previous?.get(unitKey(entry))?.grade??(entry.priorGrade===null?-1:entry.priorGrade??entry.grade)
  const rows=items.map(i=>{
   const id=unitKey(i)
   const r=receipts.get(id)
   const e=evidence.get(id)
   const state=materialState(i)
   const fields=links?evidenceFields(i):null
   const linked=fields?encode(fields):evidenceStamp(i)
   const grade=i.grade, level=i.level
   const ref=previous?.get(id)
   const beforeStamp=level===1?contentStamp({...i,grade:before(i),priorGrade:ref?.priorGrade,band:ref?.band}):contentStamp(i)
   if(fields){
    const firstStamp=level===1?contentStamp({...i,grade:i.priorGrade??i.grade,priorGrade:undefined,band:undefined}):contentStamp(i)
    traces.push(JSON.stringify([id,beforeStamp,fields,firstStamp]))
   }
   const placementOnly=e?.stamp!==linked&&r&&beforeStamp===r.stamp&&
    e?.stamp===evidenceStamp(i,{stamp:beforeStamp,grade:before})
   const common={id,iid:i.id,en:i.en,ko:i.ko,grade,level,stamp:contentStamp(i),linked,edition:editionOf(i),
    priorGrade:i.priorGrade,band:i.band,receiptGrade:r?.grade,placementOnly:!!placementOnly,alias:aliases.get(id),state,batch:r?.batch,proof:e?.stamp===linked&&e?.batch===r?.batch}
   if(level>2)return common
   const prompt=spellingPrompt(i)
   const answers=solutions(i,{type:'spelling'})
   const meanings=solutions(i,{type:'meaning'})
   const accepted=(type,v)=>check(i,{type},v)==='correct'
   const old=recordedItem(headwords.get(i.id),i.ko)
   return {...common,topic:i.topic,part:i.pos,ipa:i.ipa,example:i.example,translation:i.exampleKo,
    tip:i.tip,context:i.context,primary:headwords.get(i.id).ko,record:unitKey(old),
    prompt,group:normalize(prompt).replace(/[\s~∼]/g,''),answers,meanings,
    valid:answers.every(a=>accepted('spelling',a))&&meanings.every(a=>accepted('meaning',a))}
  })
  const orphaned=[...new Set([...receipts.keys(),...evidence.keys()])].filter(id=>!entries.has(id))
  const deps=['src/domain/grade.ts','src/domain/p02.ts','src/domain/normalize.ts','src/domain/validation.ts',
   'src/domain/editions.ts','src/domain/senses.ts','tests/validationEvidence.ts','scripts/batch/snapshot.mjs']
  const tools=Object.fromEntries(deps.map(file=>[file,sha(readFileSync(file))]))
  const data={schema:1,tools,orphaned,rows}
  const body=JSON.stringify(data)
  const output=folder+'/catalog.json', tmp=output+'.'+process.pid+'.tmp'
  mkdirSync(dirname(output),{recursive:true})
  writeFileSync(tmp,body)
  renameSync(tmp,output)
  const summary={catalog:output,sha256:sha(body),issued:rows.length,aliases:aliases.size,orphaned:orphaned.length,
   pending:rows.filter(r=>r.state!=='verified'||!r.proof).length,
   words:Array.from({length:7},(_,g)=>rows.filter(i=>i.level===1&&i.grade===g&&!i.alias).length)}
  if(links){
   const bytes=gzipSync(traces.join('\n')+'\n',{level:1})
   writeFileSync(folder+'/links.ndjson.gz.tmp',bytes)
   renameSync(folder+'/links.ndjson.gz.tmp',folder+'/links.ndjson.gz')
   summary.links=sha(bytes)
  }
  writeFileSync(folder+'/input.json',JSON.stringify(summary,null,2)+'\n')
  console.log(summary)
  return summary
 }finally{await server.close()}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const args=process.argv.slice(2).filter(a=>a!=='--links')
 await snapshot(args[0]??'.local/content-audit',args[1],process.argv.includes('--links'))
}
