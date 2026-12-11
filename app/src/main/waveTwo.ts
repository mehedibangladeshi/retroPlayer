import { FLAP_MAX_PAGES } from '@shared/jFlap'

export function editPlayingAlbum(authorized: boolean, loaded: boolean, dir: string | null, entries: { dir: string }[], open: (dir: string) => void): boolean {
  if (!authorized || !loaded || !dir || !entries.some(entry => entry.dir === dir)) return false
  open(dir)
  return true
}

export function parseFlapMove(value: unknown, state: { dir: string | null; revision: number; open: boolean; eligible: boolean }, authorized: boolean): { dir: string; revision: number; index: number; delta: -1 | 1 } {
  if (!authorized || !state.open || !state.eligible || !value || typeof value !== 'object') throw Error('J-Flap is no longer available')
  const arg = value as Record<string, unknown>
  if (typeof arg.dir !== 'string' || typeof arg.revision !== 'number' || arg.dir !== state.dir || arg.revision !== state.revision) throw Error('Album changed; reopen the text editor')
  if (typeof arg.index !== 'number' || !Number.isInteger(arg.index) || arg.index < 0 || arg.index >= FLAP_MAX_PAGES || (arg.delta !== -1 && arg.delta !== 1)) throw Error('Invalid page move')
  return { dir: arg.dir, revision: arg.revision, index: arg.index, delta: arg.delta }
}

export const canRevealFlap = (count: number): boolean => count > 0 && count < FLAP_MAX_PAGES

/** Reset player: unloads the engine (clears track, playlist, artwork, lyrics) and forgets the saved session. */
export function resetPlayer(send: (cmd: { v: 1; type: 'unload' }) => void, forgetSession: () => void): void {
  send({ v: 1, type: 'unload' })
  forgetSession()
}
