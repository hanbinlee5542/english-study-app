// Serve only the public files on loopback. Playwright intercepts every
// authenticated request, including the protected package, in the test context.
import {switchFixture} from './test-beta-switch.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const {path}=read(process.env.DAYLING_CANDIDATE?'.local/candidate.json':'.local/rehearsal.json')
const {digests,preview}=read(path+'/manifest.json')
if(preview&&process.env.DAYLING_CANDIDATE)throw Error('후보 빌드가 필요해요.')
const types={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json',txt:'text/plain'}
await switchFixture(path,read(path+'/manifest.json'))
createServer((req,res)=>{
 const key=req.url==='/'?'index.html':req.url.slice(1)
 if(!Object.hasOwn(digests,key)||key.startsWith('restricted/')||req.method!=='GET'){
  res.writeHead(404).end()
  return
 }
 res.writeHead(200,{'Content-Type':types[key.split('.').at(-1)],'Cache-Control':'private, no-store',
  'Content-Security-Policy':"default-src 'none'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://*.supabase.co https://dayling.local-test.invalid; media-src 'self' blob:; manifest-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"})
 res.end(readFileSync(path+'/assets/'+key))
}).listen(4189,'127.0.0.1')
