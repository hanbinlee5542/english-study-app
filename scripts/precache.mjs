import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const files=(await readdir('dist',{recursive:true,withFileTypes:true}))
.filter(e=>e.isFile() && e.name!=='sw.js' && !e.name.endsWith('.map'))
.map(e=>'./'+(e.parentPath+'/'+e.name).replaceAll('\\','/').replace(/^dist\//,'')).sort()
// The human-readable export is redundant on the device.
.filter(file=>file!=='./data/words.tsv')
const hash=createHash('sha256')
const manifest={}
let bytes=0
for (const file of files) {
 const data=await readFile('dist/'+file)
 manifest[file]='sha256-'+createHash('sha256').update(data).digest('base64')
 bytes+=data.length
 hash.update(file).update(data)
}
const template=await readFile('scripts/worker.js','utf8')
const name=hash.update(template).digest('hex').slice(0,16)
await writeFile('dist/sw.js','const VERSION = '+JSON.stringify(name)+', FILES = '+JSON.stringify(manifest)+', BYTES = '+bytes+';\n'+template)
console.log('Cached',files.length,'local assets for offline learning.')
