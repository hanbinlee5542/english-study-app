// Work on the two shipped lesson packs. Resolve references by lesson ID
// and meaning, never by comparing raw ordinal positions across versions.
import {readFileSync} from 'node:fs'
import {createRequire,registerHooks} from 'node:module'
import {isDeepStrictEqual} from 'node:util'
import {tracksPerFile,packTrack} from '../../src/media/pack.ts'
import {digest,sortUnique} from './scope.mjs'

function readers(){
 // The application uses extensionless TypeScript imports via Vite.
 // Resolve only these two dependencies while loading the same pure readers.
 const require=createRequire(import.meta.url)
 const hook=registerHooks({resolve(name,context,next){
  const allowed=['../content/tokens','../domain/quantities']
  return next(allowed.includes(name)?name+'.ts':name,context)
 }})
 try{
  return {...require('../../src/media/lines.ts'),...require('../../src/content/tokens.ts'),
   ...require('../../src/content/grammarIndex.ts')}
 }finally{hook.deregister()}
}
function changed(a,b,visit){
 for(const name of new Set([...a.keys(),...b.keys()]))
  if(!isDeepStrictEqual(a.get(name),b.get(name)))visit(name)
}
function trackReader({folder,edition}){
 let current,bytes
 return function sample(i){
  const no=Math.floor(i/tracksPerFile),key='restricted/'+edition.release.id+'/'+no+'.bin'
  if(edition.digests[key]===undefined)throw Error('음성 파일 누락')
  if(current!==no){
   const group=readFileSync(folder+'/assets/'+key)
   if(digest(group)!==edition.digests[key])throw Error('음성 파일 변경')
   bytes=group.buffer.slice(group.byteOffset,group.byteOffset+group.length)
   current=no
  }
  const clip=packTrack(bytes,i%tracksPerFile)
  if(!clip)throw Error('음성 트랙 복구 실패')
  return digest(new Uint8Array(clip))
 }
}
// Match the same spoken line even when an insertion renumbered the clips.
function changedAudio(a,b,archives,courseLines){
 const keys=new Set()
 if(!archives||!archives.changed)return keys
 const stamps=(data,source)=>{
  const lines=courseLines(data,data.audio.uses)
  if(lines.size!==data.audio.count)throw Error('발음 사용처의 개수가 달라요.')
  const sample=trackReader(source)
  const result=new Map()
  for(const [name,i] of lines)result.set(name,sample(i))
  return result
 }
 changed(stamps(a,archives.before),stamps(b,archives.after),key=>keys.add(key))
 return keys
}
function index(data,api){
 const heads=new Map(),senses=[],byText=new Map(),attributes=new Map(),edges=[]
 const {grammarFor}=api.indexGrammar(data.grammar??[],data.topics??[],new Map(data.patterns))
 for(const item of data.items){
  if(!item.id||heads.has(item.id))throw Error('문항 번호가 없거나 중복됐어요.')
  heads.set(item.id,item)
  if(item.en)byText.set(item.en.toLowerCase(),item.id)
  for(const s of item.senses??[item])senses.push([item.id,s.ko])
 }
 const lookup=n=>{
  if(!senses[n])throw Error('연결된 뜻을 확인할 수 없어요.')
  return senses[n]
 }
 function tag(id,value){
  if(!heads.has(id))throw Error('연결된 학습 자료를 확인할 수 없어요.')
  if(!attributes.has(id))attributes.set(id,[])
  attributes.get(id).push(value)
 }
 for(const [key,links] of data.readings??[]){
  const owner=key.split('\n')[0]
  const normalized=links.map(([n,token,options,grammar,usage])=>{
   for(const x of [n,...options??[]])edges.push([owner,lookup(x)[0]])
   return [lookup(n),token,options?.map(lookup),grammar,usage]
  })
  tag(owner,['reading',key,normalized])
 }
 for(const field of ['prior','phraseForms','actions','wordAudio']){
  for(const [n,...row] of data[field]??[]){
   const id=data.items[n]?.id
   tag(id,[field,row])
   if(field==='actions'&&row[0].phrase){
    const target=byText.get(row[0].phrase.toLowerCase())
    if(target)edges.push([id,target])
   }
  }
 }
 for(const [i,stamp] of data.stamps?.entries()??[])tag(lookup(i)[0],['stamp',stamp])
 for(const line of (data.relations??'').split(/\r?\n/)){
  if(!line.trim()||line.startsWith('#'))continue
  const ids=line.split(/\s+/).map(w=>byText.get(w.split(':')[0])).filter(Boolean)
  for(const id of ids){
   tag(id,['related',line])
   for(const peer of ids)if(id!==peer)edges.push([id,peer])
  }
 }
 const oldPics=new Map(data.oldScenes),notes=new Map(data.notes),grammar=new Map((data.grammar??[]).map(r=>[r[0],r]))
 for(const item of heads.values()){
  const {id}=item
  const attach=text=>{if(notes.has(text))tag(id,['notes',text,notes.get(text)])}
  attach(item.en)
  for(const other of item.alt??[])attach(other)
  for(const picture of [item.picture,oldPics.get(id)])if(picture){
   const scene=data.scenes?.[picture]
   tag(id,['scene',picture,scene])
   for(const en of scene?.examples??[])attach(en)
  }
  for(const s of item.senses??[item]){
   attach(s.example)
   if(!item.en)continue
   const name=grammarFor({...item,...s})
   if(name)tag(id,['grammar',name,grammar.get(name)])
  }
 }
 return {heads,attributes,edges}
}
function audioUses(data,keys,api,add,link){
 if(!keys.size)return
 const {mediaKey,tokensOf,usageReading}=api
 const matches=(text,ko=false,ipa)=>text&&keys.has(mediaKey(text,ko,ipa))
 const annotations=new Map(data.notes)
 const heard=text=>matches(text)||annotations.get(text)?.some(n=>matches(n.short)||matches(n.long))
 for(const item of data.items){
  if(matches(item.en)||(item.senses??[item]).some(s=>matches(s.ko,true)||matches(s.en??item.en,false,s.ipa)))add(item.id)
  else if(heard(item.en)||tokensOf(item.en).some(t=>matches(t))||
    item.chunks?.some(([s])=>heard(s))||item.alt?.some(t=>heard(t))||
    (item.senses??[item]).some(s=>heard(s.example))||
    data.scenes?.[item.picture]?.examples?.some(t=>heard(t)))link(item.id)
 }
 for(const [k,links] of data.readings??[])
  if(links.some(([,token,,,gloss])=>matches(token)||matches(token,false,usageReading(gloss))))link(k.split('\n')[0])
 for(const [n,token,ipa] of data.wordAudio??[])if(matches(token,false,ipa))link(data.items[n].id)
}
export function materialDelta(a,b,archives){
 const api=readers(),left=index(a,api),right=index(b,api),direct=new Set(),linked=new Set()
 changed(left.heads,right.heads,id=>direct.add(id))
 changed(left.attributes,right.attributes,id=>direct.add(id))
 const audio=changedAudio(a,b,archives,api.courseLines)
 for(const data of [a,b])audioUses(data,audio,api,id=>direct.add(id),id=>linked.add(id))
 for(const side of [left,right])for(const [owner,target] of side.edges){
  if(direct.has(target))linked.add(owner)
  if(direct.has(owner))linked.add(target)
 }
 for(const id of direct)linked.delete(id)
 const fields=sortUnique([...Object.keys(a),...Object.keys(b)]).filter(k=>k!=='items'&&!isDeepStrictEqual(a[k],b[k]))
 return {items:sortUnique([...direct]),linked:sortUnique([...linked]),audio:sortUnique([...audio]),fields}
}
