import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createServer} from 'vite'
import {collectStudy,hash} from './beta-compile.mjs'
import {englishSpeech} from './english-speech.mjs'
import {renderKey} from './voice-text.ts'
import {isolatedReading} from './isolated-reading.ts'
import {connectedReading} from './connected-reading.mjs'

export const voiceCache='.local/voice-cache/f1-1'
export const clipPath=id=>voiceCache+'/'+id.slice(0,2)+'/'+id+'.mp3'
export async function catalog(material,uses=[]){
 const app=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
 try{
  const {courseLines,readingMediaKeys}=await app.ssrLoadModule('/src/media/lines.ts')
  const lines=courseLines(material,uses)
  for(const key of readingMediaKeys(material.readings??[],material.wordAudio)){
   if(lines.has(key))continue
   uses.push(key)
   lines.set(key,lines.size)
  }
  const english=englishSpeech(material)
  const base=new Map()
  for(const item of material.items){
   if(item.level!==1||!item.ipa)continue
   base.set(item.en.toLowerCase(),item.ipa)
  }
  // Only the prepared files contain phoneme input. No engine or private
  // account content is sent to the client or a synthesis service.
  return Array.from(lines.keys(),key=>{
   if(key.startsWith('en:')){
    const [word,variant]=key.slice(3).split('|')
    const ipa=variant??base.get(word.toLowerCase())
    if(ipa){
     const source=isolatedReading(key,renderKey('ipa:'+ipa))
     return [hash(source),key,source]
    }
    const source=connectedReading(key,isolatedReading(key,renderKey('us2:'+english(renderKey(key).slice(3)))))
    return [hash(source),key,source]
   }
   const source=renderKey(key)
   return source===key?[hash(key),key]:[hash(source),key,source]
  })
 }finally{await app.close()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const scope=process.argv.includes('--all')?'all':'intro'
 const {material}=await collectStudy(scope)
 const lines=await catalog(material)
 const location=voiceCache+'/'+scope+'.json'
 mkdirSync(voiceCache,{recursive:true})
 writeFileSync(location,JSON.stringify(lines))
 console.log({scope,lines:lines.length,korean:lines.filter(([,v])=>v.startsWith('ko:')).length,location})
}
