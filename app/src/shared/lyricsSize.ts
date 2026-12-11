// Base font sizes for plain and synced lyrics in px. One global step, saved in settings.json.
export const LYRICS_SIZES = [25, 28, 32, 36, 42] as const

export const lyricsFontSize = (step: number): number => LYRICS_SIZES[parseLyricsSize(step)]

export function parseLyricsSize(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) return 0
  return Math.min(Math.max(v, 0), LYRICS_SIZES.length - 1)
}

export const stepLyricsSize = (step: number, dir: 1 | -1): number => parseLyricsSize(step + dir)
