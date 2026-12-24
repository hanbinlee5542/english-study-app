import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname} from 'node:path'
import {test} from '@playwright/test'

const media:Record<string,string>={
 '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css',
 '.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png',
 '.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8',
}

// Expose only the files in the built app's manifest on a private loopback port.
// The previous release marks its entry document so the browser can prove
// which cache actually served a navigation after an upgrade.
async function releases(){
 const worker=await readFile('dist/sw.js','utf8')
 const header=worker.slice(0,worker.indexOf('\n'))
 const parsed=/^const VERSION = "([\w-]+)", FILES = (\{.*\}), BYTES = (\d+);$/.exec(header)
 if(!parsed)throw Error('Unexpected offline manifest')
 const [,version,json,bytes]=parsed
 const hashes=JSON.parse(json) as Record<string,string>
 const files=new Map<string,Buffer>()
 await Promise.all(Object.keys(hashes).map(async name=>{
  const path=new URL(name,'http://127.0.0.1/').pathname
  files.set(path,await readFile('dist'+path))
 }))
 const html=files.get('/index.html')!
 const style=html.toString().match(/href="\.(\/assets\/index-[^"]+\.css)"/)?.[1]
 if(!style)throw Error('Missing main stylesheet')
 const css=files.get(style)!
 const oldStyle='/assets/previous.css'
 const oldCSS=Buffer.concat([css,Buffer.from('\n:root{--previous:yes}')])
 const previous=Buffer.from(html.toString().replace('<head>','<head><meta name="release" content="previous">').replace(style,oldStyle))
 const integrity=(data:Buffer)=>'sha256-'+createHash('sha256').update(data).digest('base64')
 files.delete(style)
 files.set(oldStyle,oldCSS)
 delete hashes['.'+style]
 hashes['.'+oldStyle]=integrity(oldCSS)
 hashes['./index.html']=integrity(previous)
 const size=Number(bytes)+previous.length-html.length+oldCSS.length-css.length
 const prior='const VERSION = "previous-'+version+'", FILES = '+JSON.stringify(hashes)+', BYTES = '+size+';'
 files.set('/sw.js',Buffer.from(worker.replace(header,prior)))
 files.set('/index.html',previous)
 let offline=false
 const server=createServer((req,res)=>{
  if(offline){res.destroy();return}
  const pathname=new URL(req.url??'/','http://127.0.0.1/').pathname
  const path=pathname==='/'?'/index.html':pathname
  const body=files.get(path)
  if(req.method!=='GET'||!body){res.writeHead(404).end();return}
  res.writeHead(200,{
    'Cache-Control':'no-store','Content-Type':media[extname(path)]??'application/octet-stream',
    'Content-Length':body.length
  }).end(body)
 })
 await new Promise<void>((resolve,reject)=>{
  server.once('error',reject)
  server.listen(0,'127.0.0.1',resolve)
 })
 const address=server.address()
 if(!address||typeof address==='string')throw Error('Could not start test server')
 return {
  url:'http://127.0.0.1:'+address.port+'/',version,
  deploy(){
   files.delete(oldStyle)
   files.set(style,css)
   files.set('/index.html',html)
   files.set('/sw.js',Buffer.from(worker))
  },
  block(value:boolean){offline=value},
  close(){
   return new Promise<void>(resolve=>{
    server.close(()=>resolve())
    server.closeAllConnections()
   })
  },
 }
}

export const upgrade=test.extend<{release:Awaited<ReturnType<typeof releases>>}>({
 release:async({},use)=>{
  const server=await releases()
  try{await use(server)}finally{await server.close()}
 },
 baseURL:async({release},use)=>{await use(release.url)},
})
