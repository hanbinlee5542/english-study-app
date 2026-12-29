import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync,statSync,existsSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
import {linkPack} from '../scripts/batch/link-pack.mjs'

test('opt-in packing links matching audio only and never overwrites earlier outputs',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dayling-link-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const cache=join(dir,'groups')
 mkdirSync(cache)
 const body=Buffer.from('verified bytes')
 const source=join(cache,createHash('sha256').update(body).digest('hex')+'.bin')
 const pack=join(dir,'0.bin')
 assert.throws(()=>linkPack(cache,pack,body),{code:'ENOENT'})
 writeFileSync(source,'bad bytes')
 assert.throws(()=>linkPack(cache,pack,body),/변경/)
 assert.equal(existsSync(pack),false)
 writeFileSync(source,body)
 for(const file of ['1.zip','-1.bin','manifest.json','0.bin.bak'])assert.throws(()=>linkPack(cache,join(dir,file),body),/이름/)
 linkPack(cache,pack,body)
 assert.equal(statSync(pack).nlink,2)
 assert.throws(()=>linkPack(cache,pack,body),{code:'EEXIST'})
 unlinkSync(source)
 assert.deepEqual(readFileSync(pack),body)
})
