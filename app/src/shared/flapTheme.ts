import { hexRgb, inkFor, luminance } from '@shared/ink'
import { accentColour } from '@shared/jFlapAccent'

export interface FlapTheme { bg: string; text: string }

export const DEFAULT_FLAP_THEME: Readonly<FlapTheme> = { bg: '#2f3138', text: '#c4c6ce' }

export const FLAP_THEME_PAIRS: readonly (FlapTheme & { name: string })[] = [
  { name: 'Slate', bg: '#212329', text: '#e0e1e6' },
  { name: 'Midnight', bg: '#0f1014', text: '#c9cad1' },
  { name: 'Paper', bg: '#f3ecdc', text: '#2b2118' },
  { name: 'Terminal', bg: '#101a14', text: '#8fcf8a' },
  { name: 'Amber', bg: '#2a1d0e', text: '#e3b04b' },
  { name: 'Cloud', bg: '#e7edf3', text: '#1d2430' }
]

const hexColour = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length === 7 ? accentColour(value) : undefined

/** Below this ratio the description is effectively invisible; such pairs are refused (the badge still grades the rest). */
export const MIN_THEME_CONTRAST = 2
export const isStorable = (pair: FlapTheme): boolean => contrastRatio(pair) >= MIN_THEME_CONTRAST

export function parseFlapTheme(value: unknown): FlapTheme | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const pair = value as Record<string, unknown>
  const bg = hexColour(pair.bg)
  const text = hexColour(pair.text)
  return bg && text && isStorable({ bg, text }) ? { bg, text } : undefined
}

export function contrastRatio({ bg, text }: FlapTheme): number {
  const a = luminance(hexRgb(bg))
  const b = luminance(hexRgb(text))
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

export const isReadable = (ratio: number): boolean => ratio >= 4.5

export function contrastGrade(ratio: number): 'AAA' | 'AA' | 'Large only' | 'Low' {
  if (ratio >= 7) return 'AAA'
  if (isReadable(ratio)) return 'AA'
  return ratio >= 3 ? 'Large only' : 'Low'
}

/** Sample a muted background from the cover and choose the higher-contrast ink. */
export function coverFlapTheme(cover: string): FlapTheme {
  const [r, g, b] = hexRgb(cover)
  const tint = (base: number, channel: number): number => Math.round(base * 0.62 + channel * 0.38)
  const rgb: [number, number, number] = [tint(33, r), tint(35, g), tint(41, b)]
  return { bg: '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join(''), text: inkFor(rgb) }
}
