import { expect, test, type Page } from '@playwright/test'
import { emptyMeta, initialProfile, type Question } from '../src/domain/model'
import { begin, setSession } from '../src/domain/start'
import { button, guest, restoreGuest } from './studySetup'

// Persist the old question shape so a new client also exercises resume after an update.
async function resume(page: Page, rows: [string, string][], endless = false) {
  const questions = rows.map(([word, sense], i): Question => ({
    id: 'question-' + i, type: 'spelling', item: 'base-' + word, sense,
    choices: [], words: [], gap: 0, retry: 0,
  }))
  const session = begin('단어 연습', questions, endless ? 'endless' : 'normal',
    [...new Set(questions.map(q => q.item))], ['spelling'], 0)
  const profile = setSession(initialProfile(), session)
  profile.prefs.playAnswer = false
  profile.prefs.playQuestion = false
  await restoreGuest(page, profile, session.id)
  await expect(page.locator('.prompt')).toBeVisible()
  return session.id
}

async function answer(page: Page, value: string) {
  await page.getByLabel('내 답').fill(value)
  await button(page, '확인').click()
  await expect(page.locator('.result-label')).toBeVisible()
}

test('P02 — distinguish teacher and sir, accept a synonym and explain a different word locally', async ({ page }) => {
  const sent: string[] = []
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/dictionary') sent.push(r.url()) })
  await resume(page, [['teacher', '선생님'], ['sir', '선생님'], ['autumn', '가을'], ['borrow', '빌리다']])
  for (const [prompt, response] of [
    ['선생님(교사)', 'teacher'],
    ['선생님(성인 남성을 정중하게 부를 때)', 'sir'],
    ['가을', 'fall'],
  ]) {
    await expect(page.locator('.prompt')).toHaveText(prompt)
    await expect(page.getByLabel('내 답')).toHaveAccessibleDescription(prompt)
    await answer(page, response)
    await expect(page.locator('.result-label')).toHaveText('정답이에요!')
    await expect(page.locator('.answer-meaning')).toHaveCount(0)
    await button(page, '다음').click()
  }
  await expect(page.locator('.prompt')).toContainText('빌리다')
  await answer(page, 'lend')
  await expect(page.locator('.answered .answer-meaning')).toContainText('빌려주다')
  await expect(page.locator('.solution strong').first()).toHaveText('borrow')
  await expect.poll(async () => Object.values((await guest(page)).attempts)
    .sort((a,b) => a.time-b.time).map(a => [a.sense, a.result, a.hint])).toEqual([
    ['선생님', 'correct', false], ['선생님', 'correct', false],
    ['가을', 'correct', false], ['빌리다', 'wrong', false],
  ])
  expect(sent).toEqual([])
})

for(const endless of [false,true]) {
const mode=endless?'endless':'normal'
test('P02 — marking one meaning complete immediately removes pending questions in '+mode, async ({ page }) => {
  const id = await resume(page, [
    ['hot', '뜨거운'], ['hot', '뜨거운'], ['hot', '더운'],
    ['teacher', '선생님'], ['sir', '선생님'], ['coffee', '커피'],
  ], endless)
  await answer(page, 'hot')
  const complete = button(page, '암기 완료')
  await complete.click()
  await expect(complete).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await guest(page)).meta['base-hot']?.manualBySense)
    .toContainEqual({ sense: '뜨거운', state: 4 })
  await expect.poll(async () => (await guest(page)).sessions[id].queue.map(q=>q.id))
    .toEqual(['question-0','question-2','question-3','question-4','question-5'])
  if(!endless)await expect(page.locator('.study-nav strong')).toHaveText(/1 \/ 5/)
  await page.reload()
  await expect(complete).toHaveAttribute('aria-pressed', 'true')
  await button(page, '다음').click()
  await expect(page.locator('.prompt')).toContainText('더운')
  await expect.poll(async () => {
    const session = (await guest(page)).sessions[id]
    return session.queue.slice(session.cursor).filter(q => q.item === 'base-hot').map(q => q.sense)
  }).toEqual(['더운'])
  expect(Object.values((await guest(page)).attempts)).toHaveLength(1)
})

test('P02 — a completed, unsubmitted meaning never opens during '+mode+' resume', async ({page})=>{
  const profile=initialProfile()
  const pending=['뜨거운','더운'].map((sense,n):Question=>({
    id:'old-'+n,item:'base-hot',sense,type:'spelling',retry:0,choices:[],words:[],gap:0,
  }))
  const session=begin('기존 학습',pending,endless?'endless':'normal',['base-hot'],['spelling'],0)
  profile.sessions[session.id]={...session,draft:'old draft',hints:['글자'],activeSeconds:7}
  profile.meta['base-hot']={...emptyMeta(),updated:session.started+1,manualBySense:[{sense:'뜨거운',state:4}]}
  await restoreGuest(page,profile,session.id)
  await expect(page.locator('.prompt')).toContainText('더운')
  await expect(page.getByLabel('내 답')).toHaveValue('')
  await expect(button(page,'힌트 보기')).toBeVisible()
  await expect.poll(async()=> (await guest(page)).sessions[session.id]?.total).toBe(1)
  await button(page,'학습 나가기').click()
  await button(page,'저장하고 나가기').click()
  await expect(button(page,'이어서 학습하기')).toBeVisible()
  await page.reload()
  await button(page,'이어서 학습하기').click()
  await expect(page.locator('.prompt')).toContainText('더운')
  await answer(page,'hot')
  await expect(page.locator('.result-label')).toHaveClass(/correct/)
  await button(page,'암기 완료').click()
  await expect(button(page,'암기 완료')).toHaveAttribute('aria-pressed','true')
  await button(page,'다음').click()
  await expect(page.locator('.results')).toBeVisible()
  await expect(page.locator('.results')).toContainText('1 / 1')
  await expect(page.getByRole('button',{name:/미해결 .*문제 연습하기/})).toHaveCount(0)
  await expect.poll(async()=>Object.keys((await guest(page)).attempts).length).toBe(1)
})
}
