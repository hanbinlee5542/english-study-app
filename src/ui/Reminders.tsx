import { useEffect, useRef } from 'react'
import { useApp } from '../app'
import { dateKey } from '../domain/model'
import { scheduledMinute, sendReminder } from '../storage/reminders'

export function Reminders() {
  const {
    profile: { prefs },
    time,
    cloud: { user },
    notify,
  } = useApp()
  const reported = useRef('')
  useEffect(() => {
    const schedule = prefs.reminder
    if (!schedule) return
    let active = true
    const check = () => {
      const now = Date.now()
      if (scheduledMinute(now) !== schedule) return
      void sendReminder(user.id, schedule, () => active).catch(() => {
        const key = dateKey(now) + schedule
        if (!active || reported.current === key) return
        reported.current = key
        notify('영어를 연습할 시간이에요. 기기 알림을 표시하지 못해 앱에서 알려드려요.')
      })
    }
    check()
    window.addEventListener('focus', check)
    return () => {
      active = false
      window.removeEventListener('focus', check)
    }
  }, [prefs.reminder, time, user.id, notify])
  return null
}
