import { loadLessons, loadLexicon } from './bank'

export type MissingContent = '확장 어휘' | '문장 연습'

// Keep the built-in set available even when the network stalls. Settle each
// request once so an abandoned download cannot mutate a running session.
export async function prepareLessons(signal: AbortSignal) {
  const asset = async (name: string) => {
    const response = await fetch('./data/' + name, { signal })
    if (!response.ok) throw Error('자료를 받지 못했어요.')
    const buffer = await response.arrayBuffer()
    if (signal.aborted) throw signal.reason
    return new Uint8Array(buffer)
  }
  const cancelled = new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason)
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  if(import.meta.env.DEV&&import.meta.env.DAYLING_LOCAL_AUDIO)void import('../media/dev').then(m=>m.loadDevMedia()).catch(()=>{})
  const decoder = import('./lessons')
  const [words, lessons] = await Promise.allSettled([
    Promise.race([
      Promise.all([asset('words.bin'), decoder]).then(([bytes, module]) => module.decodeTextPack(bytes)),
      cancelled,
    ]),
    Promise.race([
      Promise.all([asset('lessons.bin'), decoder]).then(([bytes, module]) => {
        if (signal.aborted) throw signal.reason
        return module.decodeLessonPack(bytes)
      }),
      cancelled,
    ]),
  ])
  const missing: MissingContent[] = []
  if (words.status === 'fulfilled') {
    try {
      loadLexicon(words.value)
    } catch {
      missing.push('확장 어휘')
    }
  } else missing.push('확장 어휘')
  if (lessons.status === 'fulfilled') loadLessons(lessons.value.items,lessons.value.reviews)
  else missing.push('문장 연습')
  return missing
}
