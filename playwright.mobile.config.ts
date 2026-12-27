import { defineConfig, devices } from '@playwright/test'

const url='http://127.0.0.1:4174/'

export default defineConfig({
 testDir:'tests',
 testMatch:/(gradeFlow\.spec|mobile\.e2e|contrast\.spec|journey\.spec|update\.spec|problemTypes\.spec|handset\.spec|practice\.spec|preferences\.spec|player\.spec|library\.spec|stats\.spec|feedbackFlow\.spec|answerMeaning\.spec|promotion\.spec)\.ts$/,
 grep:/@phone-offline|mobile flow|A0[136789]|F02|P02|V0[1-6]|P07|P04, F03|R02|P11.*(?:grade [23]|illustration)|C06|C03.*(?:folder progress|bookmark folder|saved word inside)|L02|L03, L04/,
 outputDir:'.local/mobile-results',
 workers:2,
 timeout:45000,
 expect:{timeout:9000},
 use:{
  baseURL:url,actionTimeout:12000,locale:'ko-KR',timezoneId:'Asia/Seoul',screenshot:'only-on-failure',trace:'retain-on-failure',
 },
 projects:[
   {name:'webkit-phone',use:{...devices['iPhone 15'],browserName:'webkit'}},
   {name:'chrome-phone',use:{...devices['Pixel 7'],browserName:'chromium',channel:'chrome'}},
 ],
 globalSetup:'./scripts/test-dev-server.mjs',
 reporter:'list'
})
