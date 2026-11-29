import type { LyricsEvent } from './protocol'

/** Runtime boundary: the sidecar's JSON is untrusted even when TypeScript callers are typed. */
export function isLyricsEvent(value: unknown): value is LyricsEvent {
  if (!value || typeof value !== 'object') return false
  const e = value as LyricsEvent
  if (typeof e.path !== 'string' || !Number.isSafeInteger(e.loadId) || e.loadId < 1 || !e.lyrics || typeof e.lyrics !== 'object') return false
  const l = e.lyrics
  return l.kind === 'none' || (l.kind === 'plain' && typeof l.text === 'string') ||
    (l.kind === 'timed' && Array.isArray(l.cues) && l.cues.every(c => c && Number.isSafeInteger(c.positionMs) && c.positionMs >= 0 && typeof c.text === 'string'))
}

/** A none event establishes each load, including same-path reloads. Results cannot establish identity. */
export function lyricsCache() {
  let current: LyricsEvent | null = null
  return {
    current: (): LyricsEvent | null => current,
    clear(): void { current = null },
    replay(): LyricsEvent[] {
      if (!current) return []
      if (current.lyrics.kind === 'none') return [current]
      return [{ ...current, lyrics: { kind: 'none' } }, current]
    },
    accept(event: LyricsEvent): boolean {
      if (!isLyricsEvent(event)) return false
      if (!current || event.loadId > current.loadId) {
        if (event.lyrics.kind !== 'none') return false
      } else if (event.loadId !== current.loadId || event.path !== current.path) return false
      current = event
      return true
    }
  }
}

/** Only the active track's plain payload belongs in the unsynced view. */
export function plainLyricsText(event: LyricsEvent | null, path: string | undefined): string | null {
  return event?.path === path && event?.lyrics.kind === 'plain' ? event.lyrics.text : null
}
