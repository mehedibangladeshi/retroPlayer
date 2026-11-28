import type { LyricsEvent } from './protocol'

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
      if (!Number.isSafeInteger(event.loadId) || event.loadId < 1) return false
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
