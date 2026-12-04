// Pure logic of the Album Edit dialog (no electron): the save check at the renderer trust boundary, the custom
// cover's file name, the state sent to the dialog and where the dialog opens.
import { createHash } from 'node:crypto'
import { isCassetteDesign, randomDesign, type CassetteDesign } from '@shared/cassettes'
import { albumEditCustom, type AlbumCustom } from '@shared/rack'
import type { Album } from '@shared/protocol'
import { BLANK_ALBUM_TITLE, EDIT_SECTIONS, type AlbumEditState } from '@shared/api'
import type { RackEntry } from './rack'
import type { Rect } from './dock'
import { plainTitle } from '@shared/titleMarkup'
// rack.ts helpers are passed in (index.ts passes the real ones): Node's test runner cannot resolve this module's
// extensionless relative imports at runtime, only type imports, which are erased.
type ParseCustom = (v: unknown) => AlbumCustom | undefined
type SpineText = (a: { dir: string; title: string | null; artist: string | null; year: string | null }) => string

// Fixed dialog size in DIP, after the reference layout (assets/ui/edit_window): preview left, options right, Cancel/Save below.
export const EDIT_SIZE = { width: 760, height: 532 }

/** The image the user picked and main holds until a save names it by `token` (one at a time: a new pick replaces it). */
export interface PendingCover { token: string; jpeg: Uint8Array }

/** The custom cover's file name inside userData/covers: content-addressed, so the same image is stored once. */
export const coverName = (jpeg: Uint8Array): string => createHash('sha256').update(jpeg).digest('hex').slice(0, 32) + '.jpg'

/** A picked image too big to accept (checked before it is resized or encoded). */
export const coverTooLarge = (s: { width: number; height: number }): boolean => s.width > 10000 || s.height > 10000

// coverOnly: design and custom are a snapshot; the save re-merges just the cover into the latest entry (mergeCover).
export interface SavePlan { dir: string; design: CassetteDesign; custom: AlbumCustom; write?: { name: string; jpeg: Uint8Array }; coverOnly?: true; name?: string }

/**
 * Checks an untrusted save from the dialog. The cover file name is never taken from the renderer: it is the entry's
 * existing one, or the pending pick's (then `write` asks main to store those bytes). Throws on anything invalid, or when the save is not for `editing` (the dialog's open target).
 */
export function planSave(v: unknown, entries: RackEntry[], pending: PendingCover | null, parseAlbumCustom: ParseCustom, editing: string | null): SavePlan {
  if (!v || typeof v !== 'object') throw new Error('invalid save')
  const o = v as Record<string, unknown>
  if (editing === null || o.dir !== editing) throw new Error('not the album being edited')
  const entry = typeof o.dir === 'string' ? entries.find((e) => e.dir === o.dir) : undefined
  if (!entry) throw new Error('album not in the rack')
  if (!isCassetteDesign(o.design)) throw new Error('invalid cassette design')
  // Validate before the customization parser drops empty strings as absent overrides.
  if (o.custom && typeof o.custom === 'object' && 'text' in o.custom &&
    typeof o.custom.text === 'string' && !plainTitle(o.custom.text.trim().slice(0, 200)).trim()) {
    throw new Error(BLANK_ALBUM_TITLE)
  }
  const custom = albumEditCustom(parseAlbumCustom(o.custom) ?? {})
  const metadata = entry.kind === 'mixtape' && custom.text ? { name: plainTitle(custom.text).trim() } : {}
  delete custom.cover // never from the renderer
  if (o.coverToken === undefined) {
    const cover = o.clearCover === true ? undefined : entry.custom?.cover
    return { dir: entry.dir, design: o.design, custom: cover ? { ...custom, cover } : custom, ...metadata }
  }
  if (!pending || o.coverToken !== pending.token) throw new Error('unknown cover')
  const name = coverName(pending.jpeg)
  return { dir: entry.dir, design: o.design, custom: { ...custom, cover: name }, write: { name, jpeg: pending.jpeg }, ...metadata }
}

/**
 * The Cover art window's edit button: a new cover for the playing album (`playing`, main's own state), keeping its
 * design and other overrides. Null when nothing in the rack is playing. Takes nothing from the renderer.
 */
export function planCoverOnly(entries: RackEntry[], playing: string | null, jpeg: Uint8Array): SavePlan | null {
  const entry = playing === null ? undefined : entries.find((e) => e.dir === playing)
  if (!entry) return null
  const name = coverName(jpeg)
  return { dir: entry.dir, ...mergeCover(entry, name), write: { name, jpeg }, coverOnly: true }
}

export function planClearCover(entries: RackEntry[], playing: string | null): SavePlan | null {
  const entry = playing === null ? undefined : entries.find(e => e.dir === playing)
  if (!entry) return null
  return { dir: entry.dir, ...mergeCover(entry, undefined), coverOnly: true }
}

/** The entry's design and overrides with only the cover replaced by `name`. */
export const mergeCover = (entry: RackEntry, name: string | undefined): { design: CassetteDesign; custom: AlbumCustom } => {
  const custom = { ...entry.custom }
  if (name) custom.cover = name
  else delete custom.cover
  return { design: entry.design ?? randomDesign(), custom }
}

/** What the dialog shows for one album; `album` is null when the folder could not be read. */
export function editState(entry: RackEntry, album: Album | null, customCover: string | null, spineText: SpineText, section?: unknown): AlbumEditState {
  const validSection = EDIT_SECTIONS.find((s) => s === section)
  return {
    dir: entry.dir,
    defaultText: spineText(album ?? { dir: entry.dir, title: null, artist: null, year: null }),
    cover: customCover ?? album?.cover ?? null,
    defaultCover: entry.kind === 'mixtape' ? null : album?.cover ?? null,
    design: entry.design ?? null,
    custom: entry.custom ?? {},
    ...(entry.kind === 'mixtape' ? { kind: 'mixtape' as const } : {}),
    ...(validSection ? { section: validSection } : {})
  }
}

/** Centred over the player, kept on its display's work area. */
export function editBounds(parent: Rect, area: Rect): Rect {
  const x = Math.round(parent.x + (parent.width - EDIT_SIZE.width) / 2)
  const y = Math.round(parent.y + (parent.height - EDIT_SIZE.height) / 2)
  return { x: Math.max(area.x, Math.min(x, area.x + area.width - EDIT_SIZE.width)), y: Math.max(area.y, Math.min(y, area.y + area.height - EDIT_SIZE.height)), ...EDIT_SIZE }
}
