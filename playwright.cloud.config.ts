import {defineConfig} from '@playwright/test'
import base from './playwright.config'
export default defineConfig({...base,workers:1,testIgnore:[],testMatch:/cloud\.spec\.ts/,outputDir:'.local/cloud-results',
 use:{...base.use,baseURL:'http://127.0.0.1:5176/'},
 webServer:{command:'pnpm exec vite --host 127.0.0.1 --port 5176 --mode integration --bypass-lock',url:'http://127.0.0.1:5176/',reuseExistingServer:false,timeout:30000}
})
