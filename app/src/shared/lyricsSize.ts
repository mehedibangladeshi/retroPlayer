// Plain-lyrics font sizes in px; step 0 is the original size. One global step, saved in settings.json.
export const LYRICS_SIZES = [19, 22, 26, 30, 36] as const

export const lyricsFontSize = (step: number): number => LYRICS_SIZES[parseLyricsSize(step)]

export function parseLyricsSize(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) return 0
  return Math.min(Math.max(v, 0), LYRICS_SIZES.length - 1)
}

export const stepLyricsSize = (step: number, dir: 1 | -1): number => parseLyricsSize(step + dir)
