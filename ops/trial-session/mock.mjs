// Use the existing app simulator without loading competing Playwright tests.
// A clean ephemeral directory has no real session, receipts or external routes.
import {existsSync,mkdtempSync,readFileSync,writeFileSync,realpathSync,rmSync} from 'node:fs'
import {dirname,basename,join,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const source=fileURLToPath(new URL('.',import.meta.url))
const local=realpathSync('.local')
assert.ok(existsSync('.local/candidate.json'))
const tmp=realpathSync(mkdtempSync(join(local,'qa-mock-')))
const imported=(root)=>relative(tmp,root).replaceAll('\\','/')
try{
 const original=readFileSync('tests/beta.e2e.ts','utf8')
 const marker=original.indexOf("test('T01 ")
 assert.ok(marker>0)
 const mock=original.slice(0,marker).replaceAll("from './offline'","from '../../tests/offline'")
  .replaceAll("from '../src/","from '../../src/")
 assert.equal(mock.split('const sid=randomUUID()').length,2)
 const test=readFileSync(join(source,'mock-body.txt'),'utf8').replaceAll("from './","from '"+imported(source)+"/")
 writeFileSync(join(tmp,'pair.qa.spec.ts'),mock.replace('const sid=randomUUID()','const sid=pairSid')+test,{flag:'wx'})
 writeFileSync(join(tmp,'playwright.config.ts'),`import {defineConfig} from '@playwright/test'
export default defineConfig({testDir:'.',testMatch:'pair.qa.spec.ts',timeout:430000,workers:1,reporter:'list',
 use:{channel:'chrome',locale:'ko-KR',timezoneId:'Asia/Seoul',actionTimeout:12000,trace:'off',screenshot:'off'},outputDir:'./pair-test-results'})`,{flag:'wx'})
 const cli=createRequire(import.meta.url).resolve('@playwright/test/cli')
 execFileSync(process.execPath,[cli,'test','-c',join(tmp,'playwright.config.ts')],{
  env:{...process.env,DAYLING_CANDIDATE:'1'},stdio:'inherit',windowsHide:true})
}finally{
 assert.equal(dirname(tmp),local)
 assert.ok(basename(tmp).startsWith('qa-mock-'))
 rmSync(tmp,{recursive:true})
}
