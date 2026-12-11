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

export interface TitleBox { x: number; y: number; w: number; h: number }

/** Where the title goes on each custom cassette (design px in the 767x616 composition); basic designs use LABEL.title. */
export const TITLE_BOXES: Record<(typeof CUSTOM_DESIGNS)[number], TitleBox> = {
  'low-fry-cassette': { x: 232, y: 153, w: 352, h: 23 },
  geq: { x: 214, y: 120, w: 353, h: 23 },
  'red-tape': { x: 286, y: 128, w: 208, h: 45 },
  'audio-star': { x: 211, y: 161, w: 352, h: 23 },
  'audio-master': { x: 221, y: 127, w: 352, h: 23 },
  junkman: { x: 214, y: 141, w: 352, h: 23 },
  'audio-king': { x: 259, y: 166, w: 352, h: 22 },
  'red-velvet': { x: 184, y: 311, w: 352, h: 23 },
  hero: { x: 149, y: 306, w: 273, h: 32 },
  'nagasaki-j': { x: 174, y: 183, w: 365, h: 27 },
  hissmate: { x: 226, y: 131, w: 348, h: 23 },
  'blue-bolt': { x: 202, y: 133, w: 352, h: 23 },
  'sound-machine': { x: 169, y: 188, w: 285, h: 23 },
  'audio-red': { x: 214, y: 135, w: 353, h: 23 },
  'tape-to-tape': { x: 177, y: 150, w: 352, h: 22 },
  analogic: { x: 206, y: 148, w: 338, h: 15 }
}

/** Measured mean colour under each title box; sound-machine and tape-to-tape are mixed, so they keep titleInk. */
export const BOX_COLOURS: Partial<Record<CassetteDesign, string>> = {
  'red-velvet': '#7f2a3c', 'nagasaki-j': '#4a6b93', hissmate: '#339999', 'blue-bolt': '#4485a2', 'audio-star': '#80aa87',
  'low-fry-cassette': '#dfdfdf', geq: '#d7d5cb', 'red-tape': '#d6d6d5', 'audio-master': '#d4ded5', junkman: '#d8d8d8',
  'audio-king': '#e5e5e5', hero: '#e3ecd8', 'audio-red': '#d7d3c5', analogic: '#d29acb'
}

/** Near-black or near-white, whichever has the better WCAG contrast on the box colour. */
export const chooseInk = (boxHex: string): string => (inkFor(hexRgb(boxHex)) === '#ffffff' ? '#f4f4f4' : '#1c1c1c')

export function titleInkFor(design: CassetteDesign | null): string {
  const box = design === null ? undefined : BOX_COLOURS[design]
  return box ? chooseInk(box) : titleInk(design)
}
