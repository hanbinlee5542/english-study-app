import {defineConfig,devices} from '@playwright/test'

if(process.env.npm_lifecycle_event==='test:beta')process.env.DAYLING_CANDIDATE='1'
const url='http://127.0.0.1:4189/'
export default defineConfig({
 testDir:'tests',testMatch:'beta.e2e.ts',workers:2,timeout:60000,
 outputDir:'.local/beta-results',expect:{timeout:9000},
 use:{baseURL:url,locale:'ko-KR',timezoneId:'Asia/Seoul',actionTimeout:12000,screenshot:'only-on-failure'},
 projects:[
  {name:'desktop',use:{channel:'chrome'}},
  {name:'phone',use:{...devices['Pixel 7'],browserName:'chromium',channel:'chrome'}},
  {name:'safari-engine',use:{...devices['iPhone 15'],browserName:'webkit'}}
 ],
 webServer:{command:'node scripts/test-beta-shell.mjs',url,reuseExistingServer:false,timeout:65000},reporter:'list'
})
