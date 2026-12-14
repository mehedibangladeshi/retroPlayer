import { hexRgb } from '@shared/ink'
import { accentColour } from '@shared/jFlapAccent'
import { contrastGrade, contrastRatio } from '@shared/flapTheme'

/** Colours of the synced-lyrics page: background, header title/subtitle, and the current, upcoming and past lines. */
export interface LyricsTheme { bg: string; h: string; sub: string; cur: string; up: string; past: string }
export interface LyricsThemeSave { dir: string; revision: number; theme: LyricsTheme | null }

const ROLES = ['bg', 'h', 'sub', 'cur', 'up', 'past'] as const

/** Automatic: the colours the page had before it could be themed. */
export const DEFAULT_LYRICS_THEME: Readonly<LyricsTheme> = { bg: '#212329', h: '#e8e8ec', sub: '#8c8f99', cur: '#e8e8ec', up: '#8a8d98', past: '#51545e' }

/** Presets keep past lines at 3:1 or more: they are still clickable seek targets. Automatic (the default) stays dimmer, as before. */
export const LYRICS_THEME_PRESETS: readonly (LyricsTheme & { name: string })[] = [
  { name: 'Slate', ...DEFAULT_LYRICS_THEME, past: '#6d707b' },
  { name: 'Midnight', bg: '#0f1014', h: '#f1f1f4', sub: '#8c8f99', cur: '#ffffff', up: '#9a9da8', past: '#656873' },
  { name: 'Paper', bg: '#f3ecdc', h: '#2b2118', sub: '#6b5d4c', cur: '#14100b', up: '#5d5040', past: '#8c806a' },
  { name: 'Terminal', bg: '#0d1610', h: '#b8f0b4', sub: '#6fa66b', cur: '#8fcf8a', up: '#5b8a58', past: '#4f7a4d' },
  { name: 'Amber', bg: '#2a1d0e', h: '#f6d9a0', sub: '#b08a4c', cur: '#e3b04b', up: '#b59463', past: '#8a6f43' },
  { name: 'Cloud', bg: '#e7edf3', h: '#1d2430', sub: '#5b6677', cur: '#0e1520', up: '#4c586a', past: '#78859a' }
]

/** Strict: every role a #rrggbb string, anything else is ignored whole. */
export function parseLyricsTheme(value: unknown): LyricsTheme | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const o = value as Record<string, unknown>
  const out: Partial<LyricsTheme> = {}
  for (const role of ROLES) {
    const c = typeof o[role] === 'string' && (o[role] as string).length === 7 ? accentColour(o[role]) : undefined
    if (!c) return undefined
    out[role] = c
  }
  return out as LyricsTheme
}

/** Current and upcoming lines must be readable; past lines are intentionally dim, so the badge there is informational. */
export function lyricsReadability(t: LyricsTheme): { role: 'cur' | 'up' | 'past'; ratio: number; grade: ReturnType<typeof contrastGrade> }[] {
  return (['cur', 'up', 'past'] as const).map(role => {
    const ratio = contrastRatio({ bg: t.bg, text: t[role] })
    return { role, ratio, grade: contrastGrade(ratio) }
  })
}

const mix = (a: string, b: string, t: number): string => {
  const [x, y] = [hexRgb(a), hexRgb(b)]
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

/** Optimistic pick shown while its save is pending; it belongs to one album revision only. */
export interface LyricsDraft { dir: string; revision: number; theme: LyricsTheme | null }
export const activeLyricsDraft = (draft: LyricsDraft | undefined, dir: string | null | undefined, revision: number | undefined): LyricsDraft | undefined =>
  draft && draft.dir === dir && draft.revision === revision ? draft : undefined

/** Light salmon or dark red, whichever reads better on the page background. */
export function lyricsErrorColour(bg: string): string {
  const [light, dark] = ['#ffb1a8', '#8f1d12']
  return contrastRatio({ bg, text: light }) >= contrastRatio({ bg, text: dark }) ? light : dark
}

/** Fixed variable names with validated hex values: the only way a theme reaches the DOM. */
export function lyricsThemeVars(t: LyricsTheme | undefined): Record<string, string> {
  if (!t) return {}
  return { '--ly-bg': t.bg, '--ly-h': t.h, '--ly-sub': t.sub, '--ly-cur': t.cur, '--ly-up': t.up, '--ly-past': t.past, '--ly-rule': mix(t.bg, t.h, 0.09), '--ly-error': lyricsErrorColour(t.bg) }
}
