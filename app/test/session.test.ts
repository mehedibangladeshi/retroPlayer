import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RESET_GUARD_MS, pendingAfterPlaylist, resetStep, nextSession, parseSession, restoreCommands, restoreStep, shouldSaveSession, type Session } from '../src/main/session.ts'
import type { Album, EngineEvent, TrackInfo } from '../src/shared/protocol.ts'

const v = 1 as const
const info = (path: string): TrackInfo => ({ title: 't', path, codec: 'flac', sampleRate: 44100, channels: 2 })
const state = (path: string | null, positionMs: number, status: 'stopped' | 'playing' | 'paused' | 'empty' = 'playing'): EngineEvent => ({ v, type: 'state', status, positionMs, durationMs: 1000, trackInfo: path ? info(path) : null })
const album: Album = { dir: '/m/a', title: null, artist: null, year: null, cover: null, tracks: ['/m/a/1.flac', '/m/a/2.flac'].map((path) => ({ path, title: 't', artist: null, trackNo: null, durationMs: null })) }

test('nextSession: a track of the album records the album, its index and the position', () => {
  assert.deepEqual(nextSession(undefined, album, state('/m/a/2.flac', 42)), { path: '/m/a/2.flac', album: '/m/a', index: 1, positionMs: 42 })
})

test('nextSession: a single file records no album', () => {
  assert.deepEqual(nextSession(undefined, null, state('/x/s.mp3', 7)), { path: '/x/s.mp3', album: null, index: 0, positionMs: 7 })
})

test('nextSession: position ticks move the position of the current session only', () => {
  const s: Session = { path: '/x/s.mp3', album: null, index: 0, positionMs: 7 }
  assert.deepEqual(nextSession(s, null, { v, type: 'position', positionMs: 900 }), { ...s, positionMs: 900 })
  assert.equal(nextSession(undefined, null, { v, type: 'position', positionMs: 900 }), undefined)
})

test('nextSession: an empty engine (startup, restart) keeps the saved session', () => {
  const s: Session = { path: '/x/s.mp3', album: null, index: 0, positionMs: 7 }
  assert.equal(nextSession(s, null, state(null, 0, 'empty')), s)
  assert.equal(nextSession(s, null, { v, type: 'error', code: 'engine_crashed', message: '' }), s)
})

test('restoreCommands: an album loads at the track without playing, then seeks', () => {
  assert.deepEqual(restoreCommands({ path: '/m/a/2.flac', album: '/m/a', index: 1, positionMs: 42 }), [
    { v, type: 'loadAlbum', path: '/m/a', index: 1, play: false },
    { v, type: 'seek', positionMs: 42 }
  ])
})

test('restoreCommands: a single file loads (which never plays) and skips a seek to 0', () => {
  assert.deepEqual(restoreCommands({ path: '/x/s.mp3', album: null, index: 0, positionMs: 0 }), [{ v, type: 'load', path: '/x/s.mp3' }])
})

test('parseSession: keeps a valid session and rejects a corrupt one', () => {
  const s = { path: '/x/s.mp3', album: '/x', index: 2, positionMs: 5 }
  assert.deepEqual(parseSession(s), s)
  assert.deepEqual(parseSession({ ...s, album: null }), { ...s, album: null })
  for (const bad of [null, 3, {}, { ...s, path: '' }, { ...s, index: -1 }, { ...s, index: 1.5 }, { ...s, positionMs: -1 }, { ...s, positionMs: Infinity }, { ...s, album: 4 }]) {
    assert.equal(parseSession(bad), undefined, JSON.stringify(bad))
  }
})

test('restoreStep: waits for one track state per restore command, so the load at 0:00 is never saved', () => {
  const s: Session = { path: '/m/a/2.flac', album: '/m/a', index: 1, positionMs: 42 }
  let left = restoreCommands(s).length
  left = restoreStep(left, state(null, 0, 'empty')) // engine startup
  left = restoreStep(left, { v, type: 'playlist', album })
  left = restoreStep(left, { v, type: 'artwork', cover: null })
  assert.equal(left, 2)
  left = restoreStep(left, state('/m/a/2.flac', 0, 'stopped')) // the load, still at 0:00
  assert.equal(left, 1)
  assert.equal(restoreStep(left, state('/m/a/2.flac', 40, 'stopped')), 0) // the seek: restore done
})

test('restoreStep: an error ends the wait, and with no restore nothing waits', () => {
  assert.equal(restoreStep(2, { v, type: 'error', code: 'file_not_found', message: '' }), 0)
  assert.equal(restoreStep(0, state('/x.flac', 0)), 0)
})

test('shouldSaveSession: not while the loaded album is the cleared one', () => {
  assert.equal(shouldSaveSession('/m/a', '/m/a'), false)
})

test('shouldSaveSession: a re-imported album (clearedAlbum reset) or another album saves', () => {
  assert.equal(shouldSaveSession('/m/a', null), true)
  assert.equal(shouldSaveSession('/m/b', '/m/a'), true)
})

test('shouldSaveSession: a single file (no album) always saves', () => {
  assert.equal(shouldSaveSession(null, '/m/a'), true)
  assert.equal(shouldSaveSession(null, null), true)
})

const mixtape = { id: 'mixtape:session', name: 'Road trip', paths: ['/missing.wav', '/one.wav', '/two.wav'] }
const mixSession: Session = { path: '/two.wav', album: mixtape.id, index: 1, positionMs: 42000 }

test('Mixtape session round trips its id and restores using the original input-list index, stopped', () => {
  const saved = parseSession(JSON.parse(JSON.stringify(mixSession)))!
  assert.deepEqual(restoreCommands(saved, [mixtape], () => false), [
    { v, type: 'loadPaths', paths: mixtape.paths, index: 2, play: false },
    { v, type: 'seek', positionMs: 42000 }
  ])
})

test('deleted or empty Mixtape sessions are forgotten without probing their id as a folder', () => {
  const exists = (): boolean => { throw Error('Mixtape identity is not a file') }
  assert.deepEqual(restoreCommands(mixSession, [], exists), [])
  assert.deepEqual(restoreCommands(mixSession, [{ ...mixtape, paths: [] }], exists), [])
  assert.deepEqual(restoreCommands({ ...mixSession, album: '/gone' }, [], () => false), [])
})

test('a removed Mixtape row starts the remaining list without seeking the replacement track', () => {
  assert.deepEqual(restoreCommands(mixSession, [{ ...mixtape, paths: ['/one.wav'] }]), [
    { v, type: 'loadPaths', paths: ['/one.wav'], index: 0, play: false }
  ])
})

test('Mixtape restore keeps the saved time through playlist, load-at-zero and position echoes', () => {
  const a: Album = { ...album, dir: mixtape.id, tracks: album.tracks.map((t, i) => ({ ...t, path: mixtape.paths[i + 1] })) }
  let saved: Session | undefined = mixSession
  let left = restoreCommands(mixSession, [mixtape]).length
  for (const evt of [{ v, type: 'playlist', album: a } as EngineEvent, state('/two.wav', 0, 'stopped'), { v, type: 'position', positionMs: 0 } as EngineEvent]) {
    left = restoreStep(left, evt)
    if (left === 0) saved = nextSession(saved, a, evt)
    assert.equal(saved?.positionMs, 42000)
  }
  left = restoreStep(left, state('/two.wav', 42000, 'stopped'))
  assert.equal(left, 0)
  assert.equal(nextSession(saved, a, state('/two.wav', 42000, 'stopped'))?.album, mixtape.id)
})

test('resetStep: holds until the engine reports no track or the timeout passes, so a late state cannot resurrect the session', () => {
  assert.equal(resetStep(1000, state('/m/a/1.flac', 5), 1500), 1000) // in-flight state with the old track: still ignored
  assert.equal(resetStep(1000, { v, type: 'position', positionMs: 9 }, 1500), 1000)
  assert.equal(resetStep(1000, state(null, 0, 'empty'), 1500), null)
  assert.equal(resetStep(1000, state('/m/a/1.flac', 5), 1000 + RESET_GUARD_MS + 1), null) // never sticks
  assert.equal(resetStep(null, state('/m/a/1.flac', 5), 1500), null)
})

test('pendingAfterPlaylist: only the engine\'s empty-dir (loadPaths) playlist consumes the pending Mixtape id, not a stale folder album', () => {
  assert.equal(pendingAfterPlaylist('mixtape:x', '/m/a'), 'mixtape:x') // a restore's loadAlbum reply arriving first
  assert.equal(pendingAfterPlaylist('mixtape:x', ''), null)
  assert.equal(pendingAfterPlaylist(null, '/m/a'), null)
})
