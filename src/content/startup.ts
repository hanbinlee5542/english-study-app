import { loadLessons, loadLexicon } from './bank'

export type MissingContent = '확장 어휘' | '문장 연습'

// Keep the built-in set available even when the network stalls. Settle each
// request once so an abandoned download cannot mutate a running session.
export async function prepareLessons(signal: AbortSignal) {
  const asset = async (name: string) => {
    const response = await fetch('./data/' + name, { signal })
    if (!response.ok) throw Error('자료를 받지 못했어요.')
    return response
  }
  const cancelled = new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason)
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  const [words, lessons] = await Promise.allSettled([
    Promise.race([asset('words.tsv').then((response) => response.text()), cancelled]),
    Promise.race([
      Promise.all([
        asset('lessons.bin').then((response) => response.arrayBuffer()),
        import('./lessons'),
      ]).then(([buffer, module]) => {
        if (signal.aborted) throw signal.reason
        return module.decodeLessons(new Uint8Array(buffer))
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
  if (lessons.status === 'fulfilled') loadLessons(lessons.value)
  else missing.push('문장 연습')
  return missing
}
