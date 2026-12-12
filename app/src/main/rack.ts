import { accentColour } from '@shared/jFlapAccent'
import { parseFlapTheme } from '@shared/flapTheme'
import { parseLyricsTheme } from '@shared/lyricsTheme'
import { FLAP_MAX_PAGES } from '@shared/jFlap'
import { imagePage } from '@shared/jFlapImage'
import { textPage } from '@shared/jFlapText'
// Pure model of the cassette-rack album history (no electron, no fs).
import { ALBUM_EDIT_FIELDS, albumEditCustom, SPINE_ASPECT, type AlbumCustom, type AlbumEditCustom, type RackState, type SortMode, type Spine } from '@shared/rack'
import { isCassetteDesign, randomDesign, type CassetteDesign } from '@shared/cassettes'
import type { Command, EngineEvent } from '@shared/protocol'
import { parseSpineStyle } from '@shared/spineStyle'
import { plainTitle } from '@shared/titleMarkup'

export { nameColor } from '@shared/spineColor'
export { hexRgb, inkFor, luminance } from '@shared/ink'

/** A spine as makeSpine returns it: the design is assigned by record/editAlbum. */
export type SpineBase = Omit<Spine, 'design'> & { kind?: 'mixtape' }
export interface RackEntry extends SpineBase {
  lastUsed: number
  design?: CassetteDesign
  custom?: AlbumCustom
  resume?: { index: number; path: string; positionMs: number } // where the album was left; main-only, never sent to renderers
}
export interface RackFile {
  sort: SortMode
  entries: RackEntry[] // array order = custom order
}

const HEX = /^#[0-9a-f]{6}$/i
const COVER_NAME = /^[a-f0-9]{8,64}\.jpg$/ // main writes JPEG only (readCover serves image/jpeg)

/** Keeps only the valid fields of an album's overrides; undefined when none survive. */
export function parseAlbumCustom(v: unknown): AlbumCustom | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const c: AlbumCustom = {}
  const accent = accentColour(o.accent)
  if (accent) c.accent = accent
  const flapTheme = parseFlapTheme(o.flapTheme)
  if (flapTheme) c.flapTheme = flapTheme
  const lyricsTheme = parseLyricsTheme(o.lyricsTheme)
  if (lyricsTheme) c.lyricsTheme = lyricsTheme
  if (typeof o.cover === 'string' && COVER_NAME.test(o.cover)) c.cover = o.cover
  if (typeof o.spineOffset === 'number' && o.spineOffset >= 0 && o.spineOffset <= 1) c.spineOffset = o.spineOffset
  if (typeof o.spineColor === 'string' && HEX.test(o.spineColor)) c.spineColor = o.spineColor
  if (typeof o.ink === 'string' && HEX.test(o.ink)) c.ink = o.ink
  if (typeof o.text === 'string' && o.text.trim() && plainTitle(o.text.trim())) c.text = o.text.trim().slice(0, 200)
  if (Array.isArray(o.pages)) {
    const pages = o.pages.flatMap((p) => { const parsed = imagePage(p) ?? textPage(p); return parsed ? [parsed] : [] }).slice(0, FLAP_MAX_PAGES)
    if (pages.length) c.pages = pages
  }
  const spineStyle = parseSpineStyle(o.spineStyle)
  if (spineStyle) c.spineStyle = spineStyle
  return Object.keys(c).length ? c : undefined
}

export function parseRack(raw: unknown): RackFile {
  const empty: RackFile = { sort: 'recent', entries: [] }
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { entries?: unknown }).entries)) return empty
  const r = raw as { sort?: unknown; entries: unknown[] }
  const seen = new Set<string>()
  const entries: RackEntry[] = []
  for (const e of r.entries) {
    if (!e || typeof e !== 'object') continue
    const o = e as Record<string, unknown>
    if (typeof o.dir !== 'string' || !o.dir || seen.has(o.dir)) continue
    if (typeof o.text !== 'string' || typeof o.bg !== 'string' || !HEX.test(o.bg)) continue
    if (typeof o.ink !== 'string' || !HEX.test(o.ink)) continue
    if (o.image !== null && typeof o.image !== 'string') continue
    if (typeof o.lastUsed !== 'number' || !Number.isFinite(o.lastUsed)) continue
    seen.add(o.dir)
    const entry: RackEntry = { dir: o.dir, text: o.text, image: o.image, bg: o.bg, ink: o.ink, lastUsed: o.lastUsed }
    if (o.kind === 'mixtape' && /^mixtape:[\w-]+$/.test(o.dir)) entry.kind = 'mixtape'
    if (isCassetteDesign(o.design)) entry.design = o.design
    const custom = parseAlbumCustom(o.custom)
    if (custom) entry.custom = custom
    if (typeof o.searchText === 'string') entry.searchText = o.searchText
    else if (!custom?.text && entry.kind !== 'mixtape') {
      const migrated = stripLegacyYear(entry.text, typeof o.artist === 'string' ? o.artist : undefined, typeof o.album === 'string' ? o.album : undefined)
      entry.text = migrated
      // Persist the result as search metadata (also when nothing was stripped) so a later load cannot strip again.
      entry.searchText = migrated
    }
    const rs = o.resume as Record<string, unknown> | null | undefined
    if (rs && typeof rs === 'object' && Number.isInteger(rs.index) && (rs.index as number) >= 0 && typeof rs.path === 'string' && rs.path && typeof rs.positionMs === 'number' && Number.isFinite(rs.positionMs) && rs.positionMs >= 0) {
      entry.resume = { index: rs.index as number, path: rs.path, positionMs: rs.positionMs }
    }
    entries.push(entry)
  }
  return { sort: r.sort === 'custom' ? 'custom' : 'recent', entries }
}

/** Drops the year of the old auto format `<artist> - <album> (YYYY)`. With stored metadata, the text must be exactly that
 *  format built from it, so an album title that itself ends in a year keeps it. */
export function stripLegacyYear(text: string, artist?: string, album?: string): string {
  const m = /^(.*) \((\d{4})\)$/.exec(text)
  if (!m) return text
  if (album !== undefined) {
    const base = `${artist ? `${artist} - ` : ''}${album}`
    return text === `${base} (${m[2]})` && !/ \(\d{4}\)$/.test(album) ? m[1] : text
  }
  return m[1]
}

export function spineText(a: { dir: string; title: string | null; artist: string | null; year: string | null }): string {
  const clean = (s: string | null): string => (s ?? '').trim()
  const base = a.dir.split(/[\\/]/).filter(Boolean).pop() ?? a.dir
  const album = clean(a.title) || base
  const artist = clean(a.artist)
  return `${artist ? `${artist} - ` : ''}${album}`
}

export function meanRgb(bgra: Uint8Array): [number, number, number] {
  const n = Math.floor(bgra.length / 4)
  if (n === 0) return [0, 0, 0]
  let b = 0
  let g = 0
  let r = 0
  for (let i = 0; i < n * 4; i += 4) {
    b += bgra[i]
    g += bgra[i + 1]
    r += bgra[i + 2]
  }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
}

export function spineCrop(w: number, h: number, offset = 0.5): { x: number; y: number; width: number; height: number } {
  let width = Math.round(h * SPINE_ASPECT)
  let height = h
  if (width > w) {
    width = w
    height = Math.round(w / SPINE_ASPECT)
  }
  width = Math.max(1, Math.min(w, width))
  height = Math.max(1, Math.min(h, height))
  const t = Math.max(0, Math.min(1, offset))
  return { x: Math.floor((w - width) * t), y: Math.floor((h - height) * t), width, height }
}

const withoutDesign = (s: SpineBase): SpineBase => ({ dir: s.dir, text: s.text, image: s.image, bg: s.bg, ink: s.ink, ...(s.searchText !== undefined && { searchText: s.searchText }), ...(s.kind && { kind: s.kind }) })

export function missingRackFolder(entry: RackEntry, exists: (path: string) => boolean): boolean {
  return entry.kind !== 'mixtape' && !exists(entry.dir)
}

export function record(f: RackFile, s: SpineBase, now: number, rand?: () => number): RackFile {
  if (!s.dir) return f // loadPaths albums have no folder; never persist the engine's empty identity.
  const old = f.entries.find((e) => e.dir === s.dir)
  const base = withoutDesign(s) // callers may pass a full Spine; the entry's design is kept or assigned below
  const entry: RackEntry = { ...base, ...(old?.kind && { kind: old.kind }), lastUsed: now, design: old?.design ?? randomDesign(rand), ...(old?.custom && { custom: old.custom }), ...(old?.resume && { resume: old.resume }) }
  return { ...f, entries: old ? f.entries.map((e) => (e.dir === s.dir ? entry : e)) : [...f.entries, entry] }
}

/** Replaces Album Edit's fields, preserving other editors' current customization. Unknown dir: unchanged. */
export function editAlbum(f: RackFile, dir: string, s: SpineBase, design: CassetteDesign, custom: AlbumEditCustom): RackFile {
  const base = withoutDesign(s)
  return { ...f, entries: f.entries.map((e) => {
    if (e.dir !== dir) return e
    const merged = { ...e.custom }
    for (const key of ALBUM_EDIT_FIELDS) delete merged[key]
    return { ...e, ...base, dir, design, custom: { ...merged, ...albumEditCustom(custom) } }
  }) }
}

export function remove(f: RackFile, dir: string): RackFile {
  return { ...f, entries: f.entries.filter((e) => e.dir !== dir) }
}

export function clear(f: RackFile): RackFile {
  return { sort: f.sort, entries: [] }
}

export function reorder(f: RackFile, dirs: string[]): RackFile {
  const first = [...new Set(dirs)].flatMap((d) => f.entries.filter((e) => e.dir === d))
  const listed = new Set(first.map((e) => e.dir))
  return { ...f, entries: [...first, ...f.entries.filter((e) => !listed.has(e.dir))] }
}

export function setSort(f: RackFile, sort: SortMode): RackFile {
  return { ...f, sort }
}

export function view(f: RackFile, playing: string | null = null): RackState {
  const list = f.sort === 'recent' ? [...f.entries].sort((a, b) => b.lastUsed - a.lastUsed) : f.entries
  return { sort: f.sort, nowPlaying: playing !== null && f.entries.some((e) => e.dir === playing) ? playing : null, spines: list.map((e) => ({ dir: e.dir, text: e.text, image: e.image, bg: e.bg, ink: e.ink, design: e.design ?? null, ...(e.searchText !== undefined && { searchText: e.searchText }), ...(e.custom?.spineStyle && { style: e.custom.spineStyle }) })) }
}

/** Where to resume an album: the saved file's index in the album's current track list (by path), or null to start fresh. */
export function resumePlan(resume: RackEntry['resume'] | undefined, trackPaths: string[]): { index: number; positionMs: number } | null {
  const index = resume ? (trackPaths[resume.index] === resume.path ? resume.index : trackPaths.indexOf(resume.path)) : -1
  return resume && index >= 0 ? { index, positionMs: resume.positionMs } : null
}

/** Folds an engine event into the loaded album's resume point (like nextSession). Returns `f` itself when nothing changes. */
export function foldResume(f: RackFile, album: { dir: string; tracks: { path: string }[] } | null, evt: EngineEvent): RackFile {
  if (!album || (evt.type !== 'position' && evt.type !== 'state')) return f
  const e = f.entries.find((x) => x.dir === album.dir)
  if (!e) return f
  let resume: RackEntry['resume']
  if (evt.type === 'position') {
    if (!e.resume) return f
    resume = { ...e.resume, positionMs: evt.positionMs }
  } else {
    if (!evt.trackInfo) return f
    const path = evt.trackInfo.path
    const index = album.tracks.findIndex((t) => t.path === path)
    if (index < 0) return f
    resume = { index, path, positionMs: evt.positionMs }
  }
  return { ...f, entries: f.entries.map((x) => (x === e ? { ...x, resume } : x)) }
}

/** An explicit track starts fresh; a spine resumes its plan or uses track 1 autoplay. */
export function rackPlayCommands(dir: string, plan: { index: number; positionMs: number } | number | null, trackCount?: number): Command[] {
  if (typeof plan === 'number') {
    const index = trackCount === undefined ? plan : Math.min(plan, Math.max(0, trackCount - 1))
    return [{ v: 1, type: 'loadAlbum', path: dir, index, play: true }]
  }
  if (!plan) return [{ v: 1, type: 'loadAlbum', path: dir }]
  return [
    { v: 1, type: 'loadAlbum', path: dir, index: plan.index, play: false },
    ...(plan.positionMs > 0 ? [{ v: 1, type: 'seek', positionMs: plan.positionMs } as const] : []),
    { v: 1, type: 'play' }
  ]
}
