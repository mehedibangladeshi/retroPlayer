export const BASIC_DESIGNS = ['black', 'blue', 'cream', 'grey', 'pastel-green', 'red', 'white', 'yellow'] as const
export const CUSTOM_DESIGNS = [
  'analogic', 'audio-king', 'audio-master', 'audio-red', 'audio-star', 'blue-bolt', 'geq', 'hero',
  'hissmate', 'junkman', 'low-fry-cassette', 'nagasaki-j', 'red-tape', 'red-velvet', 'sound-machine', 'tape-to-tape'
] as const
export const CASSETTE_DESIGNS = [...BASIC_DESIGNS, ...CUSTOM_DESIGNS] as const
export type CassetteDesign = (typeof CASSETTE_DESIGNS)[number]

export const isCassetteDesign = (v: unknown): v is CassetteDesign => (CASSETTE_DESIGNS as readonly unknown[]).includes(v)

export const randomDesign = (rand: () => number = Math.random): CassetteDesign =>
  BASIC_DESIGNS[Math.min(BASIC_DESIGNS.length - 1, Math.floor(rand() * BASIC_DESIGNS.length))]
