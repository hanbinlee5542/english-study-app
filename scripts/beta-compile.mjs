import {build,createServer,normalizePath} from 'vite'
import {resolve,dirname,relative} from 'node:path'
import {createHash} from 'node:crypto'
import {zipSync,strToU8} from 'fflate'

export const hash=buffer=>createHash('sha256').update(buffer).digest('hex')
const local=path=>normalizePath(relative(process.cwd(),path))
const defaults={configFile:false,publicDir:false,logLevel:'warn'}
const ssr={...defaults,server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}}
const redirects=new Map([
 ['src/content/bank','bank'],['src/content/startup','bank'],['src/content/reading','reading'],
 ['src/storage/offline','offline'],['src/content/grammar','grammar'],['src/content/scenes','scenes']
])

export function isolated(replacements){
 return {
  name:'beta-material',enforce:'pre',
  resolveId(source,importer){
   if(!importer||!source.startsWith('.'))return
   const path=local(resolve(dirname(importer),source)).replace(/\.ts$/,'')
   const target=redirects.get(path)
   if(target)return normalizePath(resolve('src/beta/'+target+'.ts'))
  },
  load(id){
   const path=local(id)
   if(Object.hasOwn(replacements,path))return replacements[path]
   if((path.startsWith('src/')||path.startsWith('content/'))&&
     (path.includes('?raw')||path.startsWith('content/')||redirects.has(path.replace(/\.ts$/,''))||
      /^src\/content\/(?:lessons|readingRules)\.ts$/.test(path)))throw Error('전체 자료를 가져올 수 없어요. '+path)
  }
 }
}
export async function collectStudy(scope){
 const server=await createServer(ssr)
 try{
  const {collect}=await server.ssrLoadModule('/scripts/collect-beta.ts')
  return collect(scope)
 }finally{await server.close()}
}

// Restore from serialized bytes in an independent module graph. Rebuilding
// a lookup must not change an IPA, a spelling, a meaning or its review.
export async function restoreStudy(data){
 const {material,replacements}=data
 const server=await createServer({...ssr,plugins:[isolated(replacements)]})
 globalThis.daylingMaterial=JSON.parse(JSON.stringify(material))
 try{
  const load=path=>server.ssrLoadModule('/src/'+path+'.ts')
  await load('content/forms')
  const {baseItems,resolved}=await load('beta/bank')
  const {materialState,unitKey}=await load('domain/validation')
  const {inSense}=await load('domain/senses')
  const {wordLinks,sentenceReading,contextualIpa}=await load('beta/reading')
  for(const [n,token,ipa] of material.wordAudio??[]){
   if(!baseItems[n]||contextualIpa(baseItems[n],token)!==ipa)throw Error('문장 속 발음 연결 오류')
  }
  const {grammarIndex,grammarFor}=await load('beta/grammar')
  const {pictureData}=await load('beta/scenes')
  let index=0
  for(const item of baseItems){
   if(item.picture&&!pictureData(item.picture))throw Error('그림 누락 '+item.id)
   for(const sense of item.senses??[item]){
    const selected=inSense(item,sense.ko)
    const key=unitKey(selected)
    if(materialState(selected)!=='verified'||unitKey(resolved[index++])!==key)throw Error('검증한 자료와 달라요. '+key)
    const topic=grammarFor(selected)
    if(topic&&!grammarIndex.has(topic))throw Error('문법 연결 오류 '+key+' / '+topic)
    const expanded=[...wordLinks(selected),...selected.example?sentenceReading(selected,selected.example).links:[]]
    for(const link of expanded)if(link.item.grade>material.maxGrade||link.choices?.some(i=>i.grade>material.maxGrade))throw Error('사전 연결 오류 '+key)
   }
  }
  if(index!==data.audit.entries)throw Error('복원 수량 불일치')
  for(const [,links] of material.readings)for(const [n,,options,grammar] of links){
   if(!resolved[n]||options?.some(i=>!resolved[i])||grammar&&!grammarIndex.has(grammar))throw Error('본문 연결 오류')
  }
 }finally{
  delete globalThis.daylingMaterial
  await server.close()
 }
}
export async function compile(entry,stem,scope,plugins=[],extra={}){
 // The earlier SSR inspection starts Vite in development mode. Reset the
 // JSX transform together with the React runtime for both release bundles.
 process.env.NODE_ENV='production'
 const result=await build({
  ...defaults,mode:'production',oxc:{jsx:{development:false}},base:'./',plugins,define:{__DAYLING_SCOPE__:JSON.stringify(scope),
   'process.env.NODE_ENV':JSON.stringify('production'),...extra},
  build:{target:'es2022',write:false,minify:true,sourcemap:false,cssCodeSplit:false,
   lib:{entry,formats:['es'],fileName:()=>stem+'.js',cssFileName:stem},
   rolldownOptions:{output:{codeSplitting:false}}}
 })
 const parts={}
 for(const part of (Array.isArray(result)?result:[result]).flatMap(r=>r.output)){
  if(![stem+'.js',stem+'.css'].includes(part.fileName)||parts[part.fileName])throw Error('포함할 수 없는 파일 '+part.fileName)
  if(part.type==='chunk'&&(part.imports.length||part.dynamicImports.length))throw Error('외부 모듈 확인 필요')
  const source=part.type==='chunk'?part.code:part.source
  if(typeof source!=='string'||!source.trim()||source.includes('.jsxDEV('))throw Error('빈 파일')
  if(part.fileName.endsWith('.css')&&/url\(["']?(?!data:)[a-z./]/i.test(source.replaceAll('url("data:','url(data:')))throw Error('외부 스타일 파일이 필요해요.')
  parts[part.fileName]=strToU8(source)
 }
 if(Object.keys(parts).length!==2)throw Error('프로그램이나 스타일이 누락됐어요.')
 return parts
}

export async function studyArchive(scope,identity,prepareAudio){
 const data=await collectStudy(scope)
 const audio=prepareAudio?await prepareAudio(data.material):undefined
 if(audio){
  data.material.audio=audio.info
  data.audit.materialHash=hash(JSON.stringify(data.material))
 }
 await restoreStudy(data)
 const parts=await compile('src/main.tsx','study',scope,[isolated(data.replacements)])
 parts['material.json']=strToU8(JSON.stringify(data.material))
 parts['version.json']=strToU8(JSON.stringify({...identity,scope}))
 const files=Object.fromEntries(Object.entries(parts).map(([name,bytes])=>[name,{size:bytes.length,hash:hash(bytes)}]))
 const archive=zipSync(parts,{level:8,mtime:new Date(2024,0,1)})
 if(archive.length>=24*1024*1024)throw Error('저장 한도 확인 필요')
 return {archive,files,audit:data.audit,audio}
}
