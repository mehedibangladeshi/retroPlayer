export interface TextPage { type: 'text'; title?: string; description?: string }
export interface ImagePage { type: 'image'; image: string; source: string; crop: { x: number; y: number; width: number; height: number }; dataUrl?: string | null }
export type FlapPage = TextPage | ImagePage
export const FLAP_MAX_PAGES = 5
export interface FlapImageScope { dir: string; revision: number; index: number }
export interface FlapImageSave extends FlapImageScope { token: string; crop?: ImagePage['crop'] }
export type FlapImageChoice = FlapImagePick | { token: string; webp: Uint8Array }
export interface FlapImageDecode extends FlapImageSave { jpeg: Uint8Array }
export interface FlapImagePick { token: string; dataUrl: string; size: { width: number; height: number }; crop: ImagePage['crop'] }
export type AlbumMode = 'cover' | 'lyric'
export type FlapEntry = 'image' | 'text'
export interface FlapAccentSave { dir: string; revision: number; colour: string | null }
export interface FlapState {
  accent?: string
  coverSwatches?: string[]
  accentAutomatic?: boolean
  reveal: boolean
  pages: FlapPage[]
  dir: string | null
  eligible: boolean
  open: boolean
  revision: number
  draft: FlapEntry | null
  message: string | null
}
export const albumTab = (mode: AlbumMode, tab: AlbumMode | 'jflap'): AlbumMode => tab === 'jflap' ? mode : tab

export interface FlapTextSave { dir: string; revision: number; index: number; page: TextPage }

/** Design squares share one 2px border; scale is reserved for three, space only for visible pages. */
export const flapVisiblePages = (open: boolean, filled: number, reveal: boolean): number =>
  !open ? 0 : filled === 0 ? 1 : Math.min(3, filled + (reveal ? 1 : 0))
export const flapSpreadWidth = (page: number, visible: number): number => {
  const count = Math.min(3, visible)
  return count === 0 ? 0 : Math.round(page * (794 * count - 2 * (count - 1)) / 794)
}

export function flapHinges(previous: number, visible: number, reduced = false) {
  return [90, -172, 172].map((closed, index) => ({
    angle: index < visible ? 0 : closed,
    delay: reduced ? 0 : previous === 0 ? index * 300 : visible === 0 ? Math.max(0, previous - 1 - index) * 300 : 0,
    inert: index >= visible
  }))
}

/** Same ease-out curve for every native width frame; callers restart from the actual current bounds. */
export function flapWidthAt(from: number, to: number, elapsed: number, reduced = false): number {
  const t = reduced ? 1 : Math.min(1, Math.max(0, elapsed / 600))
  return Math.round(from + (to - from) * (1 - (1 - t) ** 3))
}
