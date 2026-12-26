import {defineConfig,devices} from '@playwright/test'
import base from './playwright.config'
export default defineConfig({...base,workers:1,testIgnore:[],grepInvert:[],testMatch:/cloud\.spec\.ts/,outputDir:'.local/cloud-results',
 use:{...base.use,baseURL:'http://127.0.0.1:5176/'},
 projects:[
  {name:'online',grepInvert:/@phone-(?:offline|only)/},
  {name:'phone',grep:/@phone-offline/,use:{...devices['Pixel 7'],browserName:'chromium',channel:'chrome'}}
 ],
 globalSetup:'./scripts/test-dev-server.mjs'
})
