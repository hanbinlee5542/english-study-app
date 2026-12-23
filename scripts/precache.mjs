import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const files=(await readdir('dist',{recursive:true,withFileTypes:true}))
.filter(e=>e.isFile() && e.name!=='sw.js' && !e.name.endsWith('.map'))
.map(e=>'./'+(e.parentPath+'/'+e.name).replaceAll('\\','/').replace(/^dist\//,'')).sort()
const hash=createHash('sha256')
for (const file of files) hash.update(file).update(await readFile('dist/'+file))
const template=await readFile('scripts/worker.js','utf8')
const name=hash.update(template).digest('hex').slice(0,16)
await writeFile('dist/sw.js','const VERSION = '+JSON.stringify(name)+', FILES = '+JSON.stringify(files)+';\n'+template)
console.log('Cached',files.length,'local assets for offline learning.')
