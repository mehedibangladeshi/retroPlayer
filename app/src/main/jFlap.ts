import { FLAP_MAX_PAGES, flapSpreadWidth } from '@shared/jFlap'
import { ALBUM } from '@shared/layout'
import { SHADE } from '@shared/shade'
import { FLAP_BAR, FLAP_BORDER } from '@shared/flapGeometry'
import { textPage } from '@shared/jFlapText'
import type { RackFile } from './rack'
import type { AlbumCustom } from '@shared/rack'
import { fitGroup, type Rect } from './dock'
import type { FlapEntry, FlapState } from '@shared/jFlap'
export { albumTab } from '@shared/jFlap'

/** Main owns this transient session; closing never writes an album or a rack entry. */
export function flapSession() {
  let state: FlapState = { dir: null, eligible: false, open: false, revision: 0, draft: null, reveal: false, message: null, pages: [] }
  return {
    state: (): FlapState => ({ ...state }),
    saved(): void { state = { ...state, revision: state.revision + 1, draft: null, reveal: false } },
    target(dir: string | null, eligible: boolean): void {
      if (state.dir === dir && state.eligible === eligible) return
      state = { ...state, dir, eligible, open: state.open && eligible, draft: null, reveal: false, message: null, revision: state.revision + 1 }
    },
    toggle(): void { state = { ...state, open: state.eligible && !state.open, draft: null, reveal: false, message: null, revision: state.revision + 1 } },
    fold(message: string | null = null): void { state = { ...state, open: false, draft: null, reveal: false, message, revision: state.revision + 1 } },
    reveal(reveal: boolean, revision: number): boolean {
      if (!state.open || !state.eligible || revision !== state.revision) return false
      state = { ...state, reveal, draft: null }
      return true
    },
    begin(kind: FlapEntry | null, revision: number): boolean {
      if (!state.open || !state.eligible || revision !== state.revision) return false
      state = { ...state, draft: kind }
      return true
    }
  }
}

/** Design px from the album body's top (under its title bar) to the glass frame: the flap's page area lines up with it. */
const FLAP_TOP = ALBUM.FRAME_TOP - SHADE.album.barH

/** Reserve scale for the maximum three-page spread, never native space for hidden pages. */
export function flapBounds(album: { x: number; y: number; width: number; height: number }, area: { x: number; y: number; width: number; height: number }, visible = 1) {
  const frame = 2 * FLAP_BORDER // thick border on both sides, outside the page area
  const scale = album.width / 937
  const x = album.x + album.width
  const y = Math.round(album.y + FLAP_TOP * scale)
  const available = area.x + area.width - x
  const page = Math.floor(Math.min(794 * scale, (available - frame) * 794 / (794 * 3 - 4), area.y + area.height - y - FLAP_BAR - frame))
  if (available < 60 || page < 1 || y < area.y) return null
  return { x, y, width: flapSpreadWidth(page, visible) + frame, height: page + FLAP_BAR + frame }
}

/** Try the ordinary group nudge with the preferred full spread before capping page scale.
 * fitGroup leaves an oversized group intact, so unrelated windows never shrink to make room.
 */
export function flapGroupNudge(group: Rect[], album: Rect, area: Rect): { dx: number; dy: number } {
  const scale = album.width / 937
  const spread = {
    x: album.x + album.width, y: Math.round(album.y + FLAP_TOP * scale),
    width: Math.round((794 * 3 - 4) * scale) + 2 * FLAP_BORDER, height: Math.round(794 * scale) + FLAP_BAR + 2 * FLAP_BORDER
  }
  return fitGroup([...group, spread], area)
}

/** Main-only field-scoped save: renderer cannot change any other album customization. */
export function saveFlapText(file: RackFile, state: FlapState, authorized: boolean, value: unknown): RackFile {
  if (!authorized || !state.open || !state.eligible || !value || typeof value !== 'object') throw new Error('J-Flap is no longer available')
  const arg = value as Record<string, unknown>
  const entry = file.entries.find((e) => e.dir === state.dir)
  if (!entry || arg.dir !== state.dir || arg.revision !== state.revision) throw new Error('Album changed; reopen the text editor')
  const pages = [...(entry.custom?.pages ?? [])]
  if (!Number.isInteger(arg.index) || (arg.index as number) < 0 || (arg.index as number) > pages.length || (arg.index as number) >= FLAP_MAX_PAGES) throw new Error('Invalid page')
  const page = textPage(arg.page)
  if (page === undefined) throw new Error('Title must be at most 60 characters and description at most 1200')
  pages.splice(arg.index as number, 1, ...(page ? [page] : []))
  const custom: AlbumCustom = { ...entry.custom, pages }
  if (!pages.length) delete custom.pages
  return { ...file, entries: file.entries.map((e) => e === entry ? { ...e, custom } : e) }
}

/** Request target/revision is checked by IPC; hashed image references travel with their page. */
export function moveFlapPage(file: RackFile, state: FlapState, authorized: boolean, index: number, delta: -1 | 1): RackFile {
  if (!authorized || !state.open || !state.eligible) throw new Error('J-Flap is no longer available')
  const entry = file.entries.find(e => e.dir === state.dir)
  if (!entry) throw new Error('Album changed; reopen the text editor')
  const pages = [...(entry.custom?.pages ?? [])]
  const target = index + delta
  if (!Number.isInteger(index) || (delta !== -1 && delta !== 1) || index < 0 || index >= pages.length || target < 0 || target >= pages.length) return file
  ;[pages[index], pages[target]] = [pages[target], pages[index]]
  return { ...file, entries: file.entries.map(e => e === entry ? { ...e, custom: { ...e.custom, pages } } : e) }
}
