import { expect, test, type BrowserContext, type Page } from '@playwright/test'

// Stub both delivery APIs before navigation. No operating-system alert and no
// native permission prompt can be shown by these tests.
async function fixture(context: BrowserContext) {
  await context.addInitScript(() => {
    const count = (name: string) =>
      localStorage.setItem(name, String(Number(localStorage.getItem(name)) + 1))
    class DeviceNotice {
      static get permission() {
        return localStorage.getItem('permission') || 'default'
      }
      static async requestPermission() {
        count('requests')
        const choice = localStorage.getItem('choice') || 'granted'
        localStorage.setItem('permission', choice)
        return choice
      }
      constructor() {
        count('unexpected-fallback')
        throw Error('Use a registered service worker')
      }
    }
    Object.defineProperty(window, 'Notification', { value: DeviceNotice, configurable: true })
    ServiceWorkerRegistration.prototype.showNotification = async function (title, options) {
      count('attempts')
      if (localStorage.getItem('fail')) throw Error('device temporarily unavailable')
      await new Promise((resolve) => setTimeout(resolve, 60))
      localStorage.setItem('content', JSON.stringify({ title, options }))
      count('delivered')
    }
  })
}

const day = (date: number, minute = '00') =>
  new Date('2026-06-' + date + 'T19:' + minute + ':10+09:00')
const toggle = (page: Page) => page.getByRole('switch', { name: /학습 알림/ })
const read = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key)
const focus = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event('focus'))
  })
async function openSettings(page: Page) {
  await page.clock.setFixedTime(day(11, '20'))
  await page.goto('/#settings')
  await expect(toggle(page)).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
}

test('T02 notification consent is explicit, denied and unsupported devices cannot schedule', async ({
  page,
  context,
}) => {
  await fixture(context)
  await openSettings(page)
  await expect(toggle(page)).not.toBeChecked()
  expect(await read(page, 'requests')).toBeNull()
  await page.evaluate(() => localStorage.setItem('choice', 'denied'))
  await toggle(page).click()
  await expect(toggle(page)).toBeDisabled()
  await expect(toggle(page)).not.toBeChecked()
  await expect(page.getByText(/알림이 차단됐어요/)).toBeVisible()
  expect(await read(page, 'requests')).toBe('1')
  await page.evaluate(() => Object.defineProperty(window, 'Notification', { value: undefined }))
  await focus(page)
  await expect(page.getByText(/기기 알림을 지원하지 않아요/)).toBeVisible()
  await expect(toggle(page)).toBeDisabled()
  expect(await read(page, 'attempts')).toBeNull()
})

test('T02 restored times require a local grant and can be disabled without permission', async ({
  page,
  context,
}) => {
  await fixture(context)
  await openSettings(page)
  await toggle(page).click()
  const time = page.getByLabel('알림 시간')
  await expect(time).toHaveValue('19:00')
  await time.fill('19:30')
  await expect(time).toHaveValue('19:30')
  await page.evaluate(() => localStorage.removeItem('permission'))
  await page.reload()
  await expect(page.getByText(/이 기기에서도 알림을 받으려면/)).toBeVisible()
  await expect(time).toHaveValue('19:30')
  expect(await read(page, 'requests')).toBe('1')
  await page.getByRole('button', { name: '이 기기에서 알림 허용' }).click()
  await expect(page.getByText(/이 기기에서도 알림을 받으려면/)).toHaveCount(0)
  expect(await read(page, 'requests')).toBe('2')
  await expect(time).toHaveValue('19:30')
  await page.evaluate(() => localStorage.setItem('permission', 'denied'))
  await focus(page)
  await expect(page.getByText(/알림이 차단됐어요/)).toBeVisible()
  await toggle(page).click()
  await expect(time).toHaveCount(0)
  await expect(toggle(page)).toBeDisabled()
  expect(await read(page, 'attempts')).toBeNull()
})

test('T02 failed device delivery can retry, two open tabs share one daily notice', async ({
  page,
  context,
}) => {
  await fixture(context)
  await openSettings(page)
  await toggle(page).click()
  await expect(page.getByLabel('알림 시간')).toHaveValue('19:00')
  await page.evaluate(() => localStorage.setItem('fail', '1'))
  await page.clock.setFixedTime(day(12))
  await focus(page)
  await expect.poll(() => read(page, 'attempts')).toBe('1')
  expect(await read(page, 'dayling.reminder.guest')).toBeNull()
  await expect(page.getByText(/기기 알림을 표시하지 못해/)).toBeVisible()
  await page.evaluate(() => localStorage.removeItem('fail'))
  await focus(page)
  await expect.poll(() => read(page, 'delivered')).toBe('1')
  expect(await read(page, 'dayling.reminder.guest')).toBe('2026-06-12')
  const other = await context.newPage()
  await openSettings(other)
  await expect(toggle(other)).toBeChecked()
  for (const p of [page, other]) await p.clock.setFixedTime(day(13))
  await Promise.all([focus(page), focus(other)])
  await expect.poll(() => read(page, 'dayling.reminder.guest')).toBe('2026-06-13')
  await Promise.all([focus(other), focus(page)])
  await page.evaluate(async () => {
    await navigator.locks.request('dayling.reminder.guest', () => {})
  })
  expect(await read(page, 'delivered')).toBe('2')
  expect(await read(page, 'attempts')).toBe('3')
  expect(await read(page, 'unexpected-fallback')).toBeNull()
  expect(JSON.parse((await read(page, 'content'))!)).toEqual({
    title: 'Dayling · 오늘의 영어',
    options: { body: '오늘의 표현을 연습할 시간이에요.', tag: 'daily', icon: './icon-192.png' },
  })
})
test('T02 desktop delivery errors remain retryable before a worker becomes active', async ({
  page,
  context,
}) => {
  await fixture(context)
  await openSettings(page)
  await toggle(page).click()
  await expect(page.getByLabel('알림 시간')).toHaveValue('19:00')
  await page.evaluate(() => {
    class FakeNotice {
      static permission = 'granted'
      static requestPermission = () => Promise.resolve('granted')
      onerror?: () => void
      onshow?: () => void
      constructor() {
        localStorage.setItem('desktop', String(Number(localStorage.getItem('desktop')) + 1))
        setTimeout(() => {
          if (localStorage.getItem('desktop') === '1') this.onerror?.()
          else this.onshow?.()
        }, 10)
      }
    }
    Object.defineProperty(window, 'Notification', { value: FakeNotice })
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', {
      value: async () => undefined,
    })
  })
  await page.clock.setFixedTime(day(12))
  await focus(page)
  await expect(page.getByText(/기기 알림을 표시하지 못해/)).toBeVisible()
  expect(await read(page, 'dayling.reminder.guest')).toBeNull()
  await focus(page)
  await expect.poll(() => read(page, 'dayling.reminder.guest')).toBe('2026-06-12')
  expect(await read(page, 'desktop')).toBe('2')
})
test('T02 serializes reminders with IndexedDB when the two tabs cannot share a localStorage marker or Web Locks',async({page,context})=>{
  await fixture(context)
  await context.addInitScript(()=>{
    Object.defineProperty(navigator,'locks',{value:undefined})
    const write=Storage.prototype.setItem
    const read=Storage.prototype.getItem
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('dayling.reminder.'))throw new DOMException('Full','QuotaExceededError')
      return write.call(this,k,v)
    }
    Storage.prototype.getItem=function(k){
      if(k.startsWith('dayling.reminder.'))return null
      return read.call(this,k)
    }
  })
  await openSettings(page)
  await toggle(page).click()
  await expect(page.getByLabel('알림 시간')).toHaveValue('19:00')
  const other=await context.newPage()
  await openSettings(other)
  await expect(toggle(other)).toBeChecked()
  await page.clock.setFixedTime(day(12))
  await Promise.all([focus(page),focus(other)])
  await expect.poll(()=>read(page,'delivered')).toBe('1')
  await other.reload()
  await expect(toggle(other)).toBeChecked()
  await focus(other)
  // A new renderer must see the durable claim, including after reloading.
  await other.evaluate(async()=>{
    const registration=await navigator.serviceWorker.ready
    if(!registration.active)throw Error('worker not ready')
    await new Promise(resolve=>setTimeout(resolve,150))
  })
  expect(await read(page,'attempts')).toBe('1')
  expect(await read(page,'delivered')).toBe('1')
})
test('T02 recovers the same minute after the tab holding a reservation disappears',async({page,context})=>{
  await fixture(context)
  await openSettings(page)
  await toggle(page).click()
  await expect(page.getByLabel('알림 시간')).toHaveValue('19:00')
  const timestamp=day(12).getTime()
  await page.evaluate(expires=>new Promise<void>((resolve,reject)=>{
    const open=indexedDB.open('dayling')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const tx=open.result.transaction('sync','readwrite')
      tx.objectStore('sync').put({day:'2026-06-12',token:'closed-tab',expires},'dayling.reminder.guest')
      tx.oncomplete=()=>{open.result.close();resolve()}
      tx.onabort=()=>reject(tx.error)
    }
  }),timestamp+20000)
  await page.clock.setFixedTime(timestamp)
  await focus(page)
  await page.evaluate(()=>navigator.locks.request('dayling.reminder.guest',()=>{}))
  expect(await read(page,'attempts')).toBeNull()
  await page.clock.setFixedTime(timestamp+21000)
  await focus(page)
  await expect.poll(()=>read(page,'delivered')).toBe('1')
  expect(await read(page,'attempts')).toBe('1')
})
