import {execFileSync} from 'node:child_process'
import {expect,it} from 'vitest'

it('tests routine full and focused promotion, missing evidence, real service gates and recovery in PostgreSQL',()=>{
 const results=execFileSync(process.execPath,['ops/verification/self-check.mjs'],{windowsHide:true,encoding:'utf8'})
 const summary=JSON.parse(results.trim().split('\n').at(-1)!)
 expect(summary).toMatchObject({routine:['full','focused'],firstBlocked:true,staged:true,rollback:true,
   physical:0,externalRequests:0})
 expect(summary.missing).toBeGreaterThan(0)
 expect(summary.invalid).toBeGreaterThan(0)
},90000)
