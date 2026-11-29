import type { LyricsEvent } from './protocol'
export type Cue = Extract<LyricsEvent['lyrics'], { kind: 'timed' }>['cues'][number]

/** Embedded-LRC subset from the lyrics spike, also enforced by player-core.
 * Plain payload fallback supports an older sidecar without creating another clock. */
export function parseLrc(text: string): Cue[] | null {
  const utf8 = new TextEncoder()
  if (utf8.encode(text).length > 65536) return null
  const lines = Array.from(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')).filter(c => c >= ' ' || c === '\n' || c === '\t').join('').split('\n')
  if (lines.length > 2048 || lines.some(l => utf8.encode(l).length > 4096)) return null
  const cues: Cue[] = []
  let offset = 0, bytes = 0
  for (const line of lines) {
    const off = /^\[offset:([+-]?\d+)\]$/.exec(line)
    if (off) { const n = Number(off[1]); if (Math.abs(n) <= 600000) offset = n; continue }
    let rest = line
    const times: number[] = []
    while (rest.startsWith('[')) {
      const marker = /^\[(\d{1,4}):([0-5]\d)(?:\.(\d{1,3}))?\]/.exec(rest)
      if (!marker) { times.length = 0; break }
      times.push(Number(marker[1]) * 60000 + Number(marker[2]) * 1000 + Number((marker[3] ?? '').padEnd(3, '0')))
      if (times.length > 16) return null
      rest = rest.slice(marker[0].length)
    }
    for (const positionMs of times) {
      bytes += utf8.encode(rest).length
      if (cues.length >= 4096 || bytes > 262144) return null
      cues.push({ positionMs, text: rest })
    }
  }
  const sorted = cues.map(c => ({ ...c, positionMs: Math.max(0, c.positionMs + offset) })).filter(c => c.positionMs <= 86400000).sort((a, b) => a.positionMs - b.positionMs)
  const merged: Cue[] = []
  let texts: string[] = [], time = -1
  const flush = (): void => { if (texts.length) merged.push({ positionMs: time, text: texts.filter(t => t.trim()).join('\n') }); texts = [] }
  for (const cue of sorted) {
    if (cue.positionMs !== time) flush()
    time = cue.positionMs
    if (!texts.includes(cue.text)) texts.push(cue.text)
  }
  flush()
  if (merged.reduce((n, c) => n + utf8.encode(c.text).length, 0) > 262144) return null
  return merged.some(c => c.text.trim()) ? merged : null
}

/** Returns the last cue at/before an engine event; blank cues deliberately have an index. */
export function currentLyric(cues: readonly Cue[], positionMs: number): number {
  let low = 0, high = cues.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (cues[mid].positionMs <= positionMs) low = mid + 1
    else high = mid
  }
  return low - 1
}

export function lyricsFollow(following: boolean, action: 'manual' | 'programmatic' | 'follow' | 'seek' | 'reset'): boolean {
  return action === 'manual' ? false : action === 'programmatic' ? following : true
}
