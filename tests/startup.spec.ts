import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { expect, test } from '@playwright/test'

// These cases deliberately run without an existing installation or HTTP cache.
test.use({ serviceWorkers: 'block' })

test('D01, D06 — skip stalled materials, study from the bundled set, then retry without losing the set', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 670 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  const watched: string[] = []
  let resume!: () => void
  const blocked = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route('**/data/*', async (route) => {
    watched.push(new URL(route.request().url()).pathname)
    await blocked
    await route.continue().catch(() => {})
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const splash = page.locator('#startup')
  await expect(splash).toBeVisible()
  await expect(splash.getByRole('status')).toContainText('학습 자료')
  const skip = page.getByRole('button', { name: '기본 자료로 먼저 시작하기' })
  await expect(skip).toBeVisible({ timeout: 8000 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  expect(watched.sort()).toEqual(['/data/lessons.bin', '/data/words.bin'])
  await page.screenshot({ path: '.local/loading320.png', animations: 'disabled' })
  await skip.click()
  await expect(page.locator('.warning')).toContainText('확장 어휘, 문장 연습 자료 없이 시작했어요.')
  await page.getByRole('button', { name: '학습 시작하기' }).click()
  await expect(page.locator('.exercise')).toBeVisible()
  const url = page.url()
  const prompt = await page.locator('.prompt').innerText()
  resume()
  await page.locator('.warning').getByRole('button', { name: '다시 시도' }).click()
  await expect(page.locator('.warning')).toHaveCount(0)
  await expect(page.locator('.exercise')).toBeVisible()
  expect(page.url()).toBe(url)
  await expect(page.locator('.prompt')).toHaveText(prompt)
})
test('D01 — malformed content returned with HTTP 200 does not corrupt the learner library', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/data/words.bin', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<html>not a word list</html>' }),
  )
  await page.goto('/')
  await expect(page.locator('.warning')).toContainText('확장 어휘 자료를 받지 못했어요.')
  await expect(page.locator('.warning')).not.toContainText('문장 연습')
  await page.getByRole('button', { name: '학습 시작하기' }).click()
  await expect(page.locator('.exercise')).toBeVisible()
  expect(errors).toEqual([])
})

test('D01 — a mismatched practice review stays unavailable until a matching retry', async ({page}) => {
  const pack=JSON.parse(gunzipSync(readFileSync('public/data/lessons.bin')).toString('utf8'))
  pack[0].reviews.tag='previous'
  await page.route('**/data/lessons.bin',route=>route.fulfill({
    contentType:'application/octet-stream',body:gzipSync(JSON.stringify(pack)),
  }),{times:1})
  await page.goto('/')
  const warning=page.locator('.warning')
  await expect(warning).toContainText('문장 연습 자료를 받지 못했어요.')
  await expect(warning).not.toContainText('확장 어휘')
  await page.getByRole('button',{name:'학습 시작하기'}).click()
  await expect(page.locator('.exercise')).toBeVisible()
  const prompt=await page.locator('.prompt').innerText()
  const active=page.url()
  await warning.getByRole('button',{name:'다시 시도'}).click()
  await expect(warning).toHaveCount(0)
  expect(page.url()).toBe(active)
  await expect(page.locator('.prompt')).toHaveText(prompt)
})
