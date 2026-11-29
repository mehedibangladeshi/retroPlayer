import type { Lyrics } from './protocol'
import { parseLrc } from '@shared/syncedLyrics'

export const LYRICS_MAX_BYTES = 256 * 1024
export const LYRICS_IPC = { pick: 'lyrics:pick', save: 'lyrics:save' } as const

export function lyricsFileText(value: unknown): string {
  if (typeof value !== 'string' || new TextDecoder().decode(new TextEncoder().encode(value)) !== value.replace(/^\uFEFF/, '')) throw new Error('Lyrics must be UTF-8 text.')
  if (new TextEncoder().encode(value).length > LYRICS_MAX_BYTES) throw new Error('Lyrics must be 256 KB or smaller.')
  const text = value.replace(/^\uFEFF/, '')
  if (!text.trim() || text.includes('\0')) throw new Error('Enter lyrics as text before saving.')
  return text
}

export const lyricsExtension = (text: string): '.lrc' | '.txt' => parseLrc(text) ? '.lrc' : '.txt'

export function preferredLyrics(lrc: string | null, txt: string | null, embedded: Lyrics): Lyrics {
  const text = lrc ?? txt
  if (text === null) return embedded
  const cues = parseLrc(text)
  return cues ? { kind: 'timed', cues } : { kind: 'plain', text }
}

export function editableLyrics(lyrics: Lyrics | null): string {
  if (!lyrics || lyrics.kind === 'none') return ''
  if (lyrics.kind === 'plain') return lyrics.text
  return lyrics.cues.map(c => {
    const minutes = Math.floor(c.positionMs / 60000).toString().padStart(2, '0')
    const seconds = ((c.positionMs % 60000) / 1000).toFixed(3).padStart(6, '0')
    return c.text.split('\n').map(line => `[${minutes}:${seconds}]${line}`).join('\n')
  }).join('\n')
}
