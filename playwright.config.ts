import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'tests', testMatch:/.*\.spec\.ts/, timeout:30000,expect:{timeout:5000},workers:2,
 testIgnore:/cloud\.spec\.ts/,
 // Only the phone projects interrupt connectivity. Keep desktop online.
 grepInvert:/@phone-(?:offline|only)/,
 use:{baseURL:'http://127.0.0.1:4173/',channel:'chrome',locale:'ko-KR',timezoneId:'Asia/Seoul',screenshot:'only-on-failure',trace:'retain-on-failure'},
 globalSetup:'./scripts/test-dev-server.mjs',
 reporter:'list'
})
