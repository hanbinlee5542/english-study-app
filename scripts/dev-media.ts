import {existsSync,readFileSync} from 'node:fs'
import type {Plugin} from 'vite'

// Development only. Never attach an unauthenticated media route to the
// deployed Worker, the static build or a server listening on the network.
export function devMedia():Plugin{
 const dir='.local/voice-cache/f1-1/'
 const file=['all','intro'].map(name=>dir+name+'.json').find(path=>existsSync(path))
 return {
  name:'local-course-audio',
  apply:'serve',
  config(_,env){
   if(env.isPreview||!file)return
   return {define:{'import.meta.env.DAYLING_LOCAL_AUDIO':'true'}}
  },
  configureServer(server){
   if(!file)return
   const lines:unknown=JSON.parse(readFileSync(file,'utf8'))
   if(!Array.isArray(lines)||lines.some(row=>!Array.isArray(row)||typeof row[1]!=='string'||!/^[a-f0-9]{64}$/.test(row[0])))throw Error('음성 목록 확인 필요')
   const keys=JSON.stringify(lines.map(row=>row[1]))
   server.middlewares.use('/__local-speech',(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    if(req.method!=='GET'||!['localhost','127.0.0.1','::1'].includes(String(server.config.server.host))||
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host??'')||
      !['127.0.0.1','::ffff:127.0.0.1','::1'].includes(req.socket.remoteAddress??'')){
     res.writeHead(404).end()
     return
    }
    if(req.url==='/lines'){
     res.writeHead(200,{'Content-Type':'application/json'}).end(keys)
     return
    }
    const match=/^\/(0|[1-9][0-9]{0,5})$/.exec(req.url??'')
    const id=match&&lines[Number(match[1])]?.[0]
    const path=id&&dir+id.slice(0,2)+'/'+id+'.mp3'
    if(!path||!existsSync(path)){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':'audio/mpeg'}).end(readFileSync(path))
   })
  },
 }
}
