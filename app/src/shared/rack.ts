import type { FlapPage } from './jFlap'
import type { FlapTheme } from './flapTheme'
import type { LyricsTheme } from './lyricsTheme'
import type { CassetteDesign } from './cassettes'
import type { SpineStyle } from './spineStyle'

export type SortMode = 'recent' | 'custom'
export interface Spine {
  dir: string // album folder = identity
  text: string // "Artist - Album", or the user's title override
  searchText?: string // automatic artist/album text, independent of a title override
  image: string | null // cropped strip, JPEG data URL; null = no cover
  bg: string // '#rrggbb'
  ink: string // '#rrggbb'
  design: CassetteDesign | null // cassette artwork for this album; null = not assigned yet
  style?: SpineStyle // validated per-album spine text style
}
/** User overrides for one album; every field optional. */
export interface AlbumCustom {
  accent?: string // explicit J-Flap accent; absent follows the effective cover
  flapTheme?: FlapTheme
  lyricsTheme?: LyricsTheme
  pages?: FlapPage[]
  cover?: string // file name inside userData/covers/ (never a path)
  spineOffset?: number // 0..1; 0.5 = centred
  spineColor?: string // '#rrggbb': solid spine, no image
  ink?: string // '#rrggbb' text colour
  text?: string // spine text override
  spineStyle?: SpineStyle
}
/** Album Edit replaces this scope on Save; absent fields clear previous overrides (Reset). */
export const ALBUM_EDIT_FIELDS = ['cover', 'spineOffset', 'spineColor', 'ink', 'text', 'spineStyle'] as const
export type AlbumEditCustom = Pick<AlbumCustom, typeof ALBUM_EDIT_FIELDS[number]>

/** Explicit allowlist: future customization belongs to its own editor. */
export function albumEditCustom(custom: AlbumCustom): AlbumEditCustom {
  const scoped: AlbumEditCustom = {}
  for (const key of ALBUM_EDIT_FIELDS) {
    if (custom[key] !== undefined) Object.assign(scoped, { [key]: custom[key] })
  }
  return scoped
}
export interface RackState {
  sort: SortMode
  spines: Spine[] // in display order
  nowPlaying: string | null // dir of the album in the deck, if it is in the rack
}
export const SPINE_ASPECT = 211 / 1527 // width / height
