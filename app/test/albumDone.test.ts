import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { rackPlayCommands, resumePlan, type RackFile } from '../src/main/rack.ts'
import { restoreCommands, type Session } from '../src/main/session.ts'
import type { Album, EngineEvent } from '../src/shared/protocol.ts'

// Match the bundler's extensionless imports for this module's pure main dependencies.
registerHooks({ resolve(specifier, context, nextResolve) {
  if (context.parentURL?.endsWith('/main/albumDone.ts') && (specifier === './rack' || specifier === './session')) {
    return nextResolve(`${specifier}.ts`, context)
  }
  return nextResolve(specifier, context)
} })
const { foldAlbumProgress } = await import('../src/main/albumDone.ts')
registerHooks({ resolve(specifier, context, nextResolve) {
  if (context.parentURL?.endsWith('/main/mixtapes.ts') && specifier === './rack') return nextResolve('./rack.ts', context)
  return nextResolve(specifier, context)
} })
const { mixtapePlayCommands } = await import('../src/main/mixtapes.ts')

const album: Album = { dir: '/album', title: null, artist: null, year: null, cover: null, tracks: ['1.flac', '2.flac'].map((name) => ({ path: `/album/${name}`, title: name, artist: null, trackNo: null, durationMs: 1000 })) }
const last: Session = { path: '/album/2.flac', album: album.dir, index: 1, positionMs: 999 }
const first: Session = { path: '/album/1.flac', album: album.dir, index: 0, positionMs: 0 }
const rack: RackFile = { sort: 'recent', entries: [
  { dir: album.dir, text: 'Album', image: null, bg: '#000000', ink: '#ffffff', lastUsed: 1, resume: { index: last.index, path: last.path, positionMs: last.positionMs } },
  { dir: '/other', text: 'Other', image: null, bg: '#000000', ink: '#ffffff', lastUsed: 2, resume: { index: 3, path: '/other/4.flac', positionMs: 400 } }
] }
const ended: EngineEvent = { v: 1, type: 'ended' }
const state = (status: 'stopped' | 'playing' | 'paused', positionMs = 999, path = last.path): EngineEvent => ({ v: 1, type: 'state', status, positionMs, durationMs: 1000, trackInfo: { path, title: 'Track', codec: 'flac', sampleRate: 44100, channels: 2 } })

test('foldAlbumProgress: natural last-track end resets session and clears only that album resume', () => {
  const result = foldAlbumProgress(null, last, album, rack, ended, false)
  assert.deepEqual(result.session, first)
  assert.equal(result.rack.entries[0].resume, undefined)
  assert.equal(result.rack.entries[1], rack.entries[1])
  assert.equal(rack.entries[0].resume?.index, 1) // pure: input is untouched
  assert.deepEqual(restoreCommands(result.session!), [{ v: 1, type: 'loadAlbum', path: album.dir, index: 0, play: false }])
  assert.deepEqual(rackPlayCommands(album.dir, resumePlan(result.rack.entries[0].resume, album.tracks.map((t) => t.path))), [{ v: 1, type: 'loadAlbum', path: album.dir }])
})

test('foldAlbumProgress: the stopped state following ended cannot re-save the last track', () => {
  const done = foldAlbumProgress(null, last, album, rack, ended, false)
  for (const positionMs of [0, 999]) {
    const stopped = foldAlbumProgress(done.pending, done.session, album, done.rack, state('stopped', positionMs), false)
    assert.deepEqual(stopped.session, first)
    assert.equal(stopped.rack.entries[0].resume, undefined)
    assert.equal(stopped.pending, null)
    // A later explicit seek on the stopped track saves normally.
    assert.equal(foldAlbumProgress(stopped.pending, stopped.session, album, stopped.rack, state('stopped', 500), false).session?.positionMs, 500)
  }
})

test('foldAlbumProgress: manual stop mid-album or on the last track keeps the reported track and time', () => {
  for (const path of album.tracks.map((t) => t.path)) {
    const result = foldAlbumProgress(null, last, album, rack, state('stopped', 400, path), false)
    assert.deepEqual(result.session, { path, album: album.dir, index: album.tracks.findIndex((t) => t.path === path), positionMs: 400 })
    assert.equal(result.rack.entries[0].resume?.path, path)
    assert.equal(result.rack.entries[0].resume?.positionMs, 400)
    assert.equal(result.pending, null)
  }
})

test('foldAlbumProgress: pause near the last track end preserves progress', () => {
  const result = foldAlbumProgress(null, last, album, rack, state('paused'), false)
  assert.deepEqual(result.session, last)
  assert.deepEqual(result.rack.entries[0].resume, rack.entries[0].resume)
})

test('foldAlbumProgress: single file end and subsequent stopped state keep existing behaviour', () => {
  const single = { ...last, album: null, index: 0 }
  const done = foldAlbumProgress(null, single, null, rack, ended, false)
  assert.equal(done.session, single)
  assert.equal(done.rack, rack)
  const stopped = foldAlbumProgress(done.pending, done.session, null, done.rack, state('stopped', 0), false)
  assert.deepEqual(stopped.session, { ...single, positionMs: 0 })
  assert.equal(stopped.rack, rack)
})

test('foldAlbumProgress: earlier track end and Loop Song leave album progress alone', () => {
  const earlier = { ...first, positionMs: 999 }
  for (const [session, loop] of [[earlier, false], [last, true]] as const) {
    const result = foldAlbumProgress(null, session, album, rack, ended, loop)
    assert.equal(result.session, session)
    assert.equal(result.rack, rack)
    assert.equal(result.pending, null)
  }
})

test('foldAlbumProgress: a new playlist or playing state cancels a pending end', () => {
  const done = foldAlbumProgress(null, last, album, rack, ended, false)
  for (const evt of [{ v: 1, type: 'playlist', album } as EngineEvent, state('playing', 0)]) {
    const result = foldAlbumProgress(done.pending, done.session, album, done.rack, evt, false)
    assert.equal(result.pending, null)
  }
})

test('foldAlbumProgress: a one-track album resets, while absent or mismatched sessions do not', () => {
  const one = { ...album, tracks: [album.tracks[0]] }
  assert.deepEqual(foldAlbumProgress(null, first, one, rack, ended, false).session, first)
  assert.equal(foldAlbumProgress(null, first, one, rack, ended, false).rack.entries[0].resume, undefined)
  for (const session of [undefined, { ...last, album: '/other' }, { ...last, path: '/other/2.flac' }]) {
    const result = foldAlbumProgress(null, session, album, rack, ended, false)
    assert.equal(result.session, session)
    assert.equal(result.rack, rack)
  }
})

test('finished Mixtape clears rack resume and restores track 1 after the final stopped echo', () => {
  const mix = { id: 'mixtape:finished', name: 'Finished', paths: album.tracks.map(t => t.path) }
  const a = { ...album, dir: mix.id }
  const s = { ...last, album: mix.id }
  const f = { ...rack, entries: [{ ...rack.entries[0], dir: mix.id, kind: 'mixtape' as const }] }
  const done = foldAlbumProgress(null, s, a, f, ended, false)
  const stopped = foldAlbumProgress(done.pending, done.session, a, done.rack, state('stopped', 0), false)
  assert.equal(stopped.rack.entries[0].resume, undefined)
  assert.deepEqual(mixtapePlayCommands(mix, resumePlan(stopped.rack.entries[0].resume, mix.paths)), [
    { v: 1, type: 'loadPaths', paths: mix.paths, index: 0, play: true }
  ])
  assert.deepEqual(restoreCommands(stopped.session!, [mix]), [{ v: 1, type: 'loadPaths', paths: mix.paths, index: 0, play: false }])
})
