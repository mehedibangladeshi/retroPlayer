import type { Album, EngineEvent } from '@shared/protocol'
import { foldResume, type RackFile } from './rack'
import { nextSession, type Session } from './session'

/** Persist natural album completion without changing the engine's loaded track. */
export function foldAlbumProgress(
  pending: string | null,
  session: Session | undefined,
  album: Album | null,
  rack: RackFile,
  evt: EngineEvent,
  loop: boolean
): { pending: string | null; session: Session | undefined; rack: RackFile } {
  const last = album?.tracks.length ? album.tracks.length - 1 : -1
  if (evt.type === 'ended' && !loop && album && session?.album === album.dir &&
      session.index === last && session.path === album.tracks[last]?.path) {
    return {
      pending: session.path,
      session: { path: album.tracks[0].path, album: album.dir, index: 0, positionMs: 0 },
      rack: { ...rack, entries: rack.entries.map((entry) => {
        if (entry.dir !== album.dir) return entry
        const reset = { ...entry }
        delete reset.resume
        return reset
      }) }
    }
  }
  // The engine follows ended with the old track's stopped state. Consume it once;
  // subsequent user seeks/stops on that track must save normally again.
  if (pending && evt.type === 'state') {
    if (evt.status === 'stopped' && evt.trackInfo?.path === pending) return { pending: null, session, rack }
    pending = null
  }
  if (evt.type === 'playlist' || evt.type === 'error') pending = null
  if (pending && evt.type === 'position') return { pending, session, rack }
  return { pending, session: nextSession(session, album, evt), rack: foldResume(rack, album, evt) }
}
