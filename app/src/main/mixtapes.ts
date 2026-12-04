import type { Album, AlbumTrack, Command } from '@shared/protocol'
import { hexRgb, inkFor, nameColor, record, type RackFile } from './rack'
import type { Mixtape } from './mixtapeStore'
import { dirname } from 'node:path'

/** A playlist-only edit has no following state event; retain the engine's loaded path when present. */
export function playlistTrackPath(album: Album | null, currentPath: string | null): string | null {
  return currentPath && album?.tracks.some(t => t.path === currentPath) ? currentPath : null
}

/** Stored rows include duplicates and missing files; reuse decoded metadata by path. */
export function playingMixtapeAlbum(album: Album, mixtape: Mixtape, cover: string | null): Album {
  const metadata = new Map(album.tracks.map(t => [t.path, t]))
  return { ...album, dir: mixtape.id, title: mixtape.name, artist: null, year: null, cover,
    tracks: mixtapeAlbum(mixtape).tracks.map(t => metadata.get(t.path) ?? t) }
}

/** J-Flap pages belong to the playing track's source album, never to the Mixtape. */
export function mixtapePageDir(playing: string | null, path: string | null): string | null {
  return playing?.startsWith('mixtape:') ? path ? dirname(path) : null : playing
}

/** Basename fallback retains stored order, missing paths and duplicates. */
export function mixtapeAlbum(m: Mixtape): Album {
  return { dir: m.id, title: m.name, artist: null, year: null, cover: null, tracks: m.paths.map(path => ({ path, title: path.split(/[\\/]/).pop() ?? path, artist: null, trackNo: null, durationMs: null })) }
}

/** Cache metadata (including in-flight scans) by Mixtape id and full ordered list, not its editable name. */
export function mixtapePreview(scan: (paths: string[]) => Promise<AlbumTrack[] | null>): (m: Mixtape) => Promise<Album> {
  const cache = new Map<string, { key: string; tracks: Promise<AlbumTrack[]> }>()
  return async (m) => {
    const key = JSON.stringify(m.paths)
    let cached = cache.get(m.id)
    if (!cached || cached.key !== key) {
      // The cap bounds hover work; unscanned and rejected paths retain their basename labels.
      const paths = m.paths.slice(0, 200)
      cached = { key, tracks: paths.length ? scan(paths).then(tracks => tracks ?? []).catch(() => []) : Promise.resolve([]) }
      cache.set(m.id, cached)
    }
    const metadata = new Map((await cached.tracks).map(t => [t.path, t]))
    const album = mixtapeAlbum(m)
    return { ...album, tracks: album.tracks.map((t, i) => i < 200 ? metadata.get(t.path) ?? t : t) }
  }
}

export function syncMixtapeRack(f: RackFile, mixtapes: Mixtape[], now = Date.now()): RackFile {
  let next = { ...f, entries: f.entries.filter(e => e.kind !== 'mixtape' || mixtapes.some(m => m.id === e.dir)) }
  for (const m of mixtapes) {
    const old = next.entries.find(e => e.dir === m.id)
    if (old) { next = { ...next, entries: next.entries.map(e => e === old ? { ...e, kind: 'mixtape', text: e.custom?.text ?? m.name } : e) }; continue }
    const bg = nameColor(m.name)
    next = record(next, { dir: m.id, text: m.name, image: null, bg, ink: inkFor(hexRgb(bg)), kind: 'mixtape' }, now)
  }
  return next
}

export function mixtapePlayCommands(m: Mixtape, plan: { index: number; positionMs: number } | number | null = null): Command[] {
  if (!m.paths.length) return []
  const index = Math.min(Math.max(0, typeof plan === 'number' ? plan : plan?.index ?? 0), m.paths.length - 1)
  return [{ v: 1, type: 'loadPaths', paths: [...m.paths], index, play: !plan || typeof plan === 'number' },
    ...(plan && typeof plan !== 'number' ? [
      ...(plan.positionMs > 0 ? [{ v: 1, type: 'seek', positionMs: plan.positionMs } as const] : []),
      { v: 1, type: 'play' } as const
    ] : [])]
}

export async function removeMixtape(m: Mixtape, confirm: (name: string) => Promise<boolean>, remove: (id: string) => void): Promise<boolean> {
  if (!await confirm(m.name)) return false
  remove(m.id)
  return true
}
export const skippedNotice = (paths: string[] | undefined): string | null => paths?.length ? `${paths.length} files could not be played` : null
