import { dateKey } from '../domain/model'

export type ReminderPermission = NotificationPermission | 'unsupported'

export function reminderPermission(): ReminderPermission {
  if (
    !window.isSecureContext ||
    typeof Notification === 'undefined' ||
    typeof Notification.requestPermission !== 'function'
  )
    return 'unsupported'
  return Notification.permission
}

export function scheduledMinute(timestamp: number) {
  const now = new Date(timestamp)
  return [now.getHours(), now.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}

const memory = new Map<string, string>()
const active = new Set<string>()

async function display(stillActive: () => boolean) {
  const title = 'Dayling · 오늘의 영어'
  const options = { body: '오늘의 표현을 연습할 시간이에요.', tag: 'daily', icon: './icon-192.png' }
  const worker = await navigator.serviceWorker?.getRegistration?.().catch(() => undefined)
  if (!stillActive() || reminderPermission() !== 'granted') return false
  if (worker?.active && typeof worker.showNotification === 'function') {
    await worker.showNotification(title, options)
  } else {
    const notice = new Notification(title, options)
    notice.onclick = () => {
      notice.close()
      window.focus()
    }
    await new Promise<void>((resolve, reject) => {
      // Some desktop implementations omit "show". A reported failure must
      // not mark the day delivered, even when construction already succeeded.
      const timer = window.setTimeout(resolve, 3000)
      notice.onshow = () => {
        clearTimeout(timer)
        resolve()
      }
      notice.onerror = () => {
        clearTimeout(timer)
        reject(Error('Notification failed'))
      }
    })
  }
  return true
}

// A failed delivery leaves the minute available for a retry. The account
// identifier never goes into the notification or its click destination.
export async function sendReminder(owner: string, schedule: string, stillActive: () => boolean) {
  if (reminderPermission() !== 'granted' || !schedule) return
  const key = 'dayling.reminder.' + owner
  const day = dateKey(Date.now())
  const valid = () =>
    stillActive() && scheduledMinute(Date.now()) === schedule && dateKey(Date.now()) === day
  const once = async () => {
    if (!valid() || active.has(key) || memory.get(key) === day) return
    try {
      if (localStorage.getItem(key) === day) return
    } catch {
      /* A memory marker still prevents repeats in this tab. */
    }
    active.add(key)
    try {
      if (!(await display(valid))) return
      memory.set(key, day)
      try {
        localStorage.setItem(key, day)
      } catch {
        /* Private storage can be blocked. */
      }
    } finally {
      active.delete(key)
    }
  }
  if (navigator.locks) await navigator.locks.request(key, once)
  else await once()
}
