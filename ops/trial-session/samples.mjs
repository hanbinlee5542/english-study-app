import {packTrack,tracksPerFile} from '../../src/media/pack.ts'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {unzipSync} from 'fflate'
const digest=b=>createHash('sha256').update(b).digest('hex')
const raw=f=>JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,''))
import {createServer} from 'vite'
// Enumerate the same indexed readings as the application. Never require a
// developer's voice cache or a specific content release.
async function linesOf(material){
 const server=await createServer({configFile:false,publicDir:false,logLevel:'error',appType:'custom',
  server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
 try{
  const {courseLines}=await server.ssrLoadModule('/src/media/lines.ts')
  const lines=courseLines(material,material.audio.uses??[])
  assert.equal(lines.size,material.audio.count)
  return lines
 }finally{await server.close()}
}
function material(base,manifest,id){
 const data=readFileSync(base+'.zip')
 assert.equal(digest(data),id)
 const blob=unzipSync(data,{filter:row=>row.name==='material.json'&&row.originalSize<256*1024*1024})['material.json']
 assert.equal(digest(blob),manifest.files['material.json'].hash)
 return JSON.parse(Buffer.from(blob).toString())
}
export async function samples(edition){
 const c=raw('.local/candidate.json')
 assert.match(c.localid,/^[a-f0-9]{64}$/)
 assert.match(edition.id,/^[a-f0-9]{64}$/)
 assert.equal(c.release.id,edition.id)
 assert.equal(c.release.app,edition.app)
 assert.equal(c.path,'.local/editions/'+c.localid)
 const base=c.path+'/assets/restricted/'+edition.id
 const manifest=raw(c.path+'/manifest.json')
 const m=material(base,manifest,edition.id)
 const cat=await linesOf(m)
 const prior=manifest.previous
 assert.ok(prior&&/^[a-f0-9]{64}$/.test(prior.localid)&&/^[a-f0-9]{64}$/.test(prior.release.id))
 const old=raw('.local/editions/'+prior.localid+'/manifest.json')
 assert.equal(old.localid,prior.localid)
 const prev=material(c.path+'/assets/restricted/'+prior.release.id,old,prior.release.id)
 const issued=new Set(prev.items.filter(v=>v.level===1).map(v=>v.en))
 const packet=(i)=>{
  const n=Math.floor(i/tracksPerFile)
  const bin=readFileSync(base+'/'+n+'.bin')
  assert.equal(digest(bin),manifest.digests['restricted/'+edition.id+'/'+n+'.bin'])
  const file=packTrack(Uint8Array.from(bin).buffer,i%tracksPerFile)
  assert.ok(file&&file.byteLength>0)
  return {index:i,bytes:file.byteLength,hash:digest(Buffer.from(file))}
 }
 const target=['bike','bite','back','bat','pick','pit']
 const unique=m.items.filter(v=>v.level===1&&v.id.startsWith('base-')&&/^[a-z]{3,15}$/.test(v.en)&&v.example&&cat.has('en:'+v.en)&&cat.has('en:'+v.example)&&!cat.has('en:'+v.en+'|'+v.ipa))
 const pick=(v,focus=false)=>{
  assert.ok(v)
  const row=cat.get('en:'+v.en)
  const sample={word:v.en,grade:v.grade,id:v.id,...packet(row),added:!issued.has(v.en)}
  if(focus){
   const ref=cat.get('en:'+v.example)
   sample.example=packet(ref)
  }
  return sample
 }
 const clips=target.map(w=>pick(unique.find(x=>x.en===w),true))
 for(let grade=0;grade<7;grade++){
  const select=unique.filter(x=>x.grade===grade&&!target.includes(x.en)&&!x.senses?.length&&x.en.length>4&&x.en!=='apple')
  const pos=v=>cat.get('en:'+v.en)
  const selected=new Set()
  for(const slot of [0,31,-1]){
   const v=select.find(x=>!selected.has(x.en)&&(slot===-1?!issued.has(x.en):pos(x)%32===slot))||select.find(x=>!selected.has(x.en))
   assert.ok(v,'Missing sample grade '+grade)
   clips.push(pick(v,true));selected.add(v.en)
  }
 }
 assert.equal(clips.length,27)
 assert.equal(new Set(clips.map(v=>v.index)).size,27)
 assert.ok(clips.some(x=>x.index%32===0)&&clips.some(x=>x.index%32===31))
 assert.equal(new Set(clips.map(x=>x.example.index)).size,clips.length)
 assert.equal(cat.get('en:Take your time.'),0)
 return {clips,trial:['bike','apple'].map(w=>pick(unique.find(x=>x.en===w),true)),intro:packet(0)}
}
export const hash=digest
