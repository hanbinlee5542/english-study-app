// Plans contain render recipes only. A word preview never builds, verifies
// or publishes a candidate. A release is planned again from collectStudy.
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createServer} from 'vite'
import {catalog} from '../voice-catalog.mjs'
import {collectStudy,hash} from '../beta-compile.mjs'

const local=f=>/^[.]local\/(?:[\w-]+\/)*[\w.-]+$/.test(f)&&!f.includes('..')
const read=f=>JSON.parse(readFileSync(f,'utf8'))
const type=x=>x.startsWith('ipa3')?'word':x.startsWith('ko')?'korean':'english'
const summary=rows=>({links:rows.length,unique:new Set(rows.map(([k])=>k)).size})
const put=(f,obj)=>{
 const temp=f+'.'+process.pid+'.part',s=JSON.stringify(obj)
 writeFileSync(temp,s)
 renameSync(temp,f)
 return hash(s)
}
async function wordPreview(){
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  appType:'custom',optimizeDeps:{noDiscovery:true},logLevel:'warn'})
 try{
  const load=name=>server.ssrLoadModule('/'+name+'.ts')
  const {baseItems,loadLexicon}=await load('src/content/bank')
  const {decodeTextPack}=await load('src/content/lessons')
  const {inSense}=await load('src/domain/senses')
  const {unitKey}=await load('src/domain/validation')
  const {readingKey}=await load('src/beta/material')
  const {sentenceReading,notation}=await load('src/content/reading')
  loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
  const items=baseItems.filter(i=>i.level===1)
  const entries=items.flatMap(i=>(i.senses??[i]).map(s=>inSense(i,s.ko)))
  const index=new Map(entries.map((i,n)=>[unitKey(i),n]))
  const readings=[],notes=new Map()
  for(const i of entries){
   const en=i.example
   if(!en)continue
   const links=[]
   for(const link of sentenceReading(i,en).links){
    const n=index.get(unitKey(link.item))
    const options=link.choices?.map(a=>index.get(unitKey(a)))
    if(n==null||options?.includes(undefined))continue
    links.push([n,link.token,options??null,link.grammar??null,link.usage?.gloss??null])
   }
   if(links.length)readings.push([readingKey(i,en),links])
   const annotations=notation(en)
   if(annotations.length)notes.set(en,annotations)
  }
  return {items,grammar:[],scenes:{},wordAudio:[],notes:[...notes],readings}
 }finally{await server.close()}
}

export function split(before,after,preview=false){
 function index(rows){
  if(!Array.isArray(rows)||!rows.length)throw Error('Empty catalog')
  const out=new Map()
  for(const row of rows){
   const [sha,k]=row,recipe=row.at(-1)
   if(row.length<2||row.length>3||!k||out.has(k)||hash(recipe)!==sha||
      !k.startsWith(type(recipe)==='korean'?'ko:':'en:'))throw Error('Invalid clip '+k)
   out.set(k,row)
  }
  return out
 }
 const old=index(before),next=index(after)
 const shared=new Set(before.map(row=>hash(row.at(-1).replace(/^us[23]:/,'us4:'))))
 const reuse=[],changed=[],preserved=[],missing=[],added=[],upgraded=[],work={english:[],word:[],korean:[]}
 for(const [k,r] of old){
  if(!next.has(k)&&!preview)missing.push(k)
 }
 for(const [k,r] of next){
  const prev=old.get(k),recipe=r.at(-1),mode=type(recipe)
  if(mode==='english'&&!recipe.startsWith('us4:'))throw Error('Unexpected English recipe '+k)
  if(prev){
   const engine=prev.at(-1)
   if(!/^us[234]:/.test(engine)){
    if(prev[0]!==r[0])changed.push([k,engine,recipe])
    else preserved.push(k)
    continue
   }
   if(recipe===engine){
    preserved.push(k)
    continue
   }
   if(recipe===engine.replace(/^us[23]:/,'us4:')){
    upgraded.push(k)
    continue
   }
   if(mode!=='english')throw Error('Unexpected engine change '+k)
   changed.push([k,engine,recipe])
  }else added.push(k)
  if(shared.has(r[0]))reuse.push(k)
  else work[mode].push(r)
 }
 const protectedChanges=changed.filter(([,engine])=>!/^us[234]:/.test(engine))
 return {missing,changed,protectedChanges,summary:{shared:reuse.length,preserved:preserved.length,upgraded:upgraded.length,
  added:added.length,changed:changed.length,missing:missing.length,protectedChanges:protectedChanges.length},work}
}

// A retired example must identify the exact old recording, the unchanged
// definition ID and the new recording that this edition will actually play.
export function confirmExamples(before,after,missing,items,examples=[]){
 if(!Array.isArray(examples)||examples.length!==missing.length)throw Error('Unaccounted example change')
 if(!examples.length)return
 const removed=new Set(missing)
 const old=new Map(before.map(r=>[r[1],r])),next=new Map(after.map(r=>[r[1],r]))
 const active=new Map()
 for(const i of items)if(i.level===1)for(const s of i.senses??[i])active.set(i.id+'|'+s.ko,'en:'+s.example)
 for(const [name,sha,id,replacement] of examples){
  const ref=old.get(name)
  if(!removed.delete(name)||!ref||ref[0]!==sha||!ref.at(-1).startsWith('us4:')||
    !next.get(replacement)?.at(-1).startsWith('us4:')||active.get(id)!==replacement)
   throw Error('Unverified example replacement '+name)
 }
}

export async function prepare(guard,folder,preview=false){
 if(!local(guard)||!local(folder))throw Error('Use project-local files')
 const issued=read(guard)
 if(!local(issued.catalog)||hash(readFileSync(issued.catalog))!==issued.sha256)throw Error('Missing or unpinned baseline')
 const source=read(issued.catalog)
 const material=preview?await wordPreview():(await collectStudy('all')).material
 const after=await catalog(material)
 const {summary:counts,missing,changed,protectedChanges,work}=split(source,after,preview)
 mkdirSync(folder,{recursive:true})
 const info={preview,issued:issued.sha256,...counts,...summary(after)}
 put(folder+'/changes.json',{...info,missing,changed,protectedChanges})
 if(protectedChanges.length||missing.length&&!issued.examples)throw Error('Protected audio differs, inspect '+folder+'/changes.json')
 if(!preview&&issued.examples){
  confirmExamples(source,after,missing,material.items,issued.examples)
  info.replaced=missing.length
  info.examplesHash=hash(JSON.stringify(issued.examples))
 }
 const inputs={}
 for(const [name,rows] of Object.entries(work)){
  if(!rows.length)continue
  const file=folder+'/'+name+'.json',sha256=put(file,rows)
  const input=inputs[name]={catalog:file,sha256,...summary(rows)}
  put(folder+'/'+name+'-plan.json',input)
 }
 const master=folder+'/catalog.json'
 const result={...info,inputs,catalog:master,sha256:put(master,after)}
 put(folder+'/plan.json',result)
 console.log(result)
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [guard,folder,arg]=process.argv.slice(2)
 if(!['--preview','--verified'].includes(arg))throw Error('Select --preview (words) or --verified (all)')
 await prepare(guard,folder,arg==='--preview')
}
