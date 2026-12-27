import { expect, test, type Page } from '@playwright/test'
import { initialProfile, type Question } from '../src/domain/model'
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

test('P02 — marking one meaning complete survives a refresh and skips only that meaning in endless practice', async ({ page }) => {
  const id = await resume(page, [
    ['hot', '뜨거운'], ['hot', '뜨거운'], ['hot', '더운'],
    ['teacher', '선생님'], ['sir', '선생님'], ['coffee', '커피'],
  ], true)
  await answer(page, 'hot')
  const complete = button(page, '암기 완료')
  await complete.click()
  await expect(complete).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await guest(page)).meta['base-hot']?.manualBySense)
    .toContainEqual({ sense: '뜨거운', state: 4 })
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
