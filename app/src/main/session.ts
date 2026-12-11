import { PROTOCOL_VERSION, type Album, type Command, type EngineEvent } from '@shared/protocol'
import type { Mixtape } from './mixtapeStore'

/** Last track and position in settings.json. `album` is a folder or stable Mixtape id (null for a single file). */
export interface Session { path: string; album: string | null; index: number; positionMs: number }

/** Folds an engine event into the session. `album` is the latest `playlist` album, which arrives before its tracks' states. */
export function nextSession(s: Session | undefined, album: Album | null, evt: EngineEvent): Session | undefined {
  if (evt.type === 'position') return s && { ...s, positionMs: evt.positionMs }
  // No track (startup, engine restart): keep what was saved so it can still be restored.
  if (evt.type !== 'state' || !evt.trackInfo) return s
  const path = evt.trackInfo.path
  const index = album ? album.tracks.findIndex((t) => t.path === path) : -1
  return album && index >= 0 ? { path, album: album.dir, index, positionMs: evt.positionMs } : { path, album: null, index: 0, positionMs: evt.positionMs }
}

/** After "Clear cassette rack" the still-loaded album must not re-save its progress; single files always save. */
export function shouldSaveSession(loadedAlbum: string | null, clearedAlbum: string | null): boolean {
  return loadedAlbum === null || loadedAlbum !== clearedAlbum
}

/** Commands that put the engine back on the saved track and position, without playing. */
export function restoreCommands(s: Session, mixtapes: Mixtape[] = [], exists: (path: string) => boolean = () => true): Command[] {
  const v = PROTOCOL_VERSION
  if (s.album?.startsWith('mixtape:')) {
    const mixtape = mixtapes.find(m => m.id === s.album)
    if (!mixtape?.paths.length) return []
    // The engine filters missing rows. Its saved playlist index may differ from loadPaths' input index.
    const index = mixtape.paths[s.index] === s.path ? s.index : mixtape.paths.indexOf(s.path)
    const load: Command = { v, type: 'loadPaths', paths: [...mixtape.paths], index: Math.max(0, index), play: false }
    return index >= 0 && s.positionMs > 0 ? [load, { v, type: 'seek', positionMs: s.positionMs }] : [load]
  }
  if (!exists(s.album ?? s.path)) return []
  const load: Command = s.album ? { v, type: 'loadAlbum', path: s.album, index: s.index, play: false } : { v, type: 'load', path: s.path }
  return s.positionMs > 0 ? [load, { v, type: 'seek', positionMs: s.positionMs }] : [load]
}

/**
 * Restore states still to come: each restore command yields one state with a track (the load's at 0:00, then the
 * seek's). Until they are in, the session must not be saved, or a quit mid-restore would keep 0:00. An error ends it.
 */
export function restoreStep(left: number, evt: EngineEvent): number {
  if (left === 0 || evt.type === 'error') return 0
  return evt.type === 'state' && evt.trackInfo ? left - 1 : left
}

// settings.json can be hand-edited or corrupt: accept a session only if every field is sane.
export function parseSession(raw: unknown): Session | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const r = raw as Record<string, unknown>
  const ok =
    typeof r.path === 'string' && r.path.length > 0 &&
    (r.album === null || (typeof r.album === 'string' && r.album.length > 0)) &&
    Number.isInteger(r.index) && (r.index as number) >= 0 &&
    typeof r.positionMs === 'number' && Number.isFinite(r.positionMs) && r.positionMs >= 0
  return ok ? { path: r.path as string, album: r.album as string | null, index: r.index as number, positionMs: r.positionMs as number } : undefined
}

/** How long a Reset player ignores session events at most, in case the engine's empty state never arrives. */
export const RESET_GUARD_MS = 3000

/** Reset guard: `since` (ms) while events must be ignored, null once the engine reports no track or the guard times out. */
export function resetStep(since: number | null, evt: EngineEvent, now: number): number | null {
  if (since === null || now - since > RESET_GUARD_MS) return null
  return evt.type === 'state' && !evt.trackInfo ? null : since
}

/** The pending Mixtape id after a playlist event: only a loadPaths reply (empty dir) uses it up; a folder album's reply (e.g. a startup restore still in flight) must not. */
export function pendingAfterPlaylist(pending: string | null, albumDir: string | undefined): string | null {
  return albumDir === '' ? null : pending
}
