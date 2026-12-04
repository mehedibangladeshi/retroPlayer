import { hexRgb, inkFor } from '@shared/ink'

export const BASIC_DESIGNS = ['black', 'blue', 'cream', 'grey', 'pastel-green', 'red', 'white', 'yellow'] as const
export const CUSTOM_DESIGNS = [
  'analogic', 'audio-king', 'audio-master', 'audio-red', 'audio-star', 'blue-bolt', 'geq', 'hero',
  'hissmate', 'junkman', 'low-fry-cassette', 'nagasaki-j', 'red-tape', 'red-velvet', 'sound-machine', 'tape-to-tape'
] as const
export const CASSETTE_DESIGNS = [...BASIC_DESIGNS, ...CUSTOM_DESIGNS] as const
export type CassetteDesign = (typeof CASSETTE_DESIGNS)[number]

// Mean RGB of the title strip (84,90)-(1110,150) in each shipped 1172x684
// cassette PNG, compositing base, mid and reel in paint order; rounded to bytes.
export const LABEL_COLOURS: Record<CassetteDesign, string> = {
  black: '#3c3c3c',
  blue: '#4558a3',
  cream: '#d7d3c5',
  grey: '#a3a3a3',
  'pastel-green': '#add0b3',
  red: '#cc0000',
  white: '#e0e0e0',
  yellow: '#e5cf34',
  analogic: '#a569a2',
  'audio-king': '#e3e2e1',
  'audio-master': '#c3dac6',
  'audio-red': '#d7d3c5',
  'audio-star': '#86af8d',
  'blue-bolt': '#528ea8',
  geq: '#d6d2ba',
  hero: '#dad9c9',
  hissmate: '#48a1a1',
  junkman: '#cbcccd',
  'low-fry-cassette': '#d5d6db',
  'nagasaki-j': '#6e827d',
  'red-tape': '#d8caa8',
  'red-velvet': '#82283a',
  'sound-machine': '#af8a85',
  'tape-to-tape': '#e7adad'
}

export function titleInk(design: CassetteDesign | null): string {
  const colour = design === null ? undefined : LABEL_COLOURS[design]
  if (!colour) return '#7f2a3c'
  const label = hexRgb(colour)
  const ink = hexRgb(inkFor(label))
  // Let the label tint the ink, like a slightly translucent print on the cassette.
  return '#' + ink.map((channel, i) => Math.round(channel * 0.82 + label[i] * 0.18).toString(16).padStart(2, '0')).join('')
}

export const isCassetteDesign = (v: unknown): v is CassetteDesign => (CASSETTE_DESIGNS as readonly unknown[]).includes(v)

export const randomDesign = (rand: () => number = Math.random): CassetteDesign =>
  BASIC_DESIGNS[Math.min(BASIC_DESIGNS.length - 1, Math.floor(rand() * BASIC_DESIGNS.length))]
