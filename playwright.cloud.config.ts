import {defineConfig} from '@playwright/test'
import base from './playwright.config'
export default defineConfig({...base,workers:1,testIgnore:[],testMatch:/cloud\.spec\.ts/,outputDir:'.local/cloud-results',
 use:{...base.use,baseURL:'http://127.0.0.1:5176/'},
 globalSetup:'./scripts/test-dev-server.mjs'
})
