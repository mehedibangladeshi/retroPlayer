import type { AlbumTrack } from '@shared/protocol'

/** Adjacent destination for Alt+Arrow reorder; a boundary is a no-op. */
export function keyboardMoveIndex(key: string, index: number, count: number): number | null {
  if (index < 0 || index >= count) return null
  const to = key === 'ArrowUp' ? index - 1 : key === 'ArrowDown' ? index + 1 : -1
  return to >= 0 && to < count ? to : null
}

export function missingRecheckInterval(mixtape: boolean, visibility: DocumentVisibilityState): number | null {
  return mixtape && visibility === 'visible' ? 5000 : null
}

/** "01. Title": the number is the track's place in the album; the artist is never shown. */
export function trackRowName(track: AlbumTrack, i: number): string {
  return `${String(i + 1).padStart(2, '0')}. ${track.title}`
}

export function formatDuration(ms: number | null): string {
  if (ms == null) return ''
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${ss}` : `${Math.floor(s / 60)}:${ss}`
}
