import { type Profile, type Session, type Task, type Question, uid } from './model'

export function begin(
  title: string,
  queue: Question[],
  mode: Session['mode'] = 'normal',
  pool: string[] = [],
  types: Task[] = [],
  estimate = 1,
): Session {
  const now = Date.now()
  if (!queue.length) throw new Error('조건에 맞는 문제가 없어요.')
  return {
    id: uid(),
    title,
    queue,
    mode,
    pool,
    types,
    cursor: 0,
    started: now,
    updated: now,
    finished: 0,
    draft: '',
    order: [],
    hints: [],
    submitted: null,
    total: mode === 'test' ? 14 : queue.length,
    estimate,
    activeSeconds: 0,
    finalRound: false,
  }
}
export function setSession(p: Profile, s: Session): Profile {
  return { ...p, sessions: { ...p.sessions, [s.id]: s } }
}
