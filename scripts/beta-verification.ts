import {createHash} from 'node:crypto'
import {lstatSync,readFileSync} from 'node:fs'
import {releasePolicy} from './beta-eligibility.ts'

// Only the acceptance plan can change independently of a frozen payload.
// Keep this an exact list. New/other scripts, migrations, fixtures, app code,
// data, build inputs and Worker access rules stay under the original Git lock.
// A plan edit invalidates *every* automatic log, never a real device event.
const planFiles=[
 'scripts/beta-verification.ts','scripts/beta-candidate.mjs','scripts/beta-regression.mjs',
 'scripts/beta-eligibility.ts','scripts/beta-first.ts','scripts/beta-transition.ts','scripts/check-beta-browsers.mjs',
 'scripts/beta-impact.ts','scripts/beta-impact-files.ts','tests/betaImpact.test.ts',
 'supabase/migrations/20261226054308_dayling_impact_review.sql',
 'supabase/migrations/20261226025137_dayling_mobile_offline_checks.sql',
 'playwright.config.ts','playwright.beta.config.ts','playwright.cloud.config.ts','playwright.mobile.config.ts',
 'tests/betaEligibility.test.ts','tests/betaFixture.ts','tests/beta.e2e.ts','tests/cloud.spec.ts',
 'tests/betaRoutine.test.ts','tests/promotion.test.ts','tests/promotion.spec.ts',
 'tests/answerMeaning.test.ts','tests/answerMeaning.spec.ts','tests/manualMastery.test.ts','tests/feedbackFlow.spec.ts',
 'tests/offline.ts','tests/studySetup.ts',
 'tests/gradeFlow.spec.ts','tests/handset.spec.ts','tests/journey.spec.ts','tests/mobile.e2e.ts','tests/player.spec.ts',
 'tests/practice.spec.ts','tests/preferences.spec.ts','tests/problemTypes.spec.ts','tests/update.spec.ts'
]
export const planExclusions=planFiles.map(file=>':(top,exclude,literal)'+file)
// The release-only SQL lives outside the package input tree, like the
// earlier one-off checks. Version it without expanding Git exclusions.
export const phoneCheckSQL='ops/first-release/supabase/migrations/20261227054249_dayling_iphone_home_checks.sql'
export const iphoneVoiceSQL='ops/first-release/supabase/migrations/20261227061433_dayling_iphone_voice_scope.sql'

function readSource(file:string){
 if(!lstatSync(file).isFile())throw Error('검사 계획 파일의 경로를 확인해 주세요.')
 return readFileSync(file)
}
export function verificationId(read=readSource){
 const tools=['server','scope','update','proof','jobs','material','verify','self-check'].map(f=>'ops/verification/'+f+'.mjs')
 const files=[...planFiles,phoneCheckSQL,iphoneVoiceSQL,'tests/p02.test.ts',...tools].map(file=>[file,createHash('sha256').update(read(file)).digest('hex')])
 return createHash('sha256').update(JSON.stringify([releasePolicy,files])).digest('hex')
}
export function currentLog(header:string,localid:string,verification:string,suite:string){
 const parts=header.split(' ')
 return parts.length===4&&parts[0]===localid&&Number.isFinite(Date.parse(parts[1]))&&
  parts[2]===suite&&parts[3]===verification
}
