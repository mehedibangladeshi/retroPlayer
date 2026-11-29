import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { MixtapeStore, editPaths } from '../src/main/mixtapeStore.ts'
import { editPlaybackCommands, missingMixtapePaths, blocksMixtapePlayback } from '../src/main/mixtapeEdit.ts'

test('row edits preserve duplicates, remove one occurrence and reject invalid indexes', () => {
  const paths = ['/a', '/missing', '/a', '/b']
  assert.deepEqual(editPaths(paths, { type: 'remove', index: 2 }), ['/a', '/missing', '/b'])
  assert.deepEqual(editPaths(paths, { type: 'move', index: 0, to: 3 }), ['/missing', '/a', '/b', '/a'])
  assert.deepEqual(editPaths(paths, { type: 'move', index: 3, to: 0 }), ['/b', '/a', '/missing', '/a'])
  for (const index of [-1, 4, 0.5, NaN]) assert.throws(() => editPaths(paths, { type: 'remove', index }), /index/)
  assert.throws(() => editPaths(paths, { type: 'move', index: 0, to: 4 }), /index/)
  assert.deepEqual(paths, ['/a', '/missing', '/a', '/b'])
})

const playing = { path: '/a', status: 'playing' as const, positionMs: 1200 }
test('edited playback keeps current track/time, advances on unique removal and stops at the end', () => {
  const load = (paths: string[], index: number, play: boolean) => ({ v: 1, type: 'loadPaths', paths, index, play })
  for (const status of ['playing', 'paused', 'stopped'] as const) {
    assert.deepEqual(editPlaybackCommands(['/b', '/a'], ['/a', '/b'], { ...playing, status }), [{ ...load(['/a', '/b'], 0, false), keepPlaying: true }])
  }
  assert.deepEqual(editPlaybackCommands(['/a', '/b'], ['/b'], playing), [load(['/b'], 0, true)])
  assert.deepEqual(editPlaybackCommands(['/b', '/a'], ['/b'], playing), [load(['/b'], 0, false), { v: 1, type: 'stop' }])
  assert.deepEqual(editPlaybackCommands(['/a'], [], playing), [{ v: 1, type: 'stop' }])
  assert.deepEqual(editPlaybackCommands(['/a'], [], null), [])
  assert.deepEqual(editPlaybackCommands(['/a', '/b'], ['/b'], { ...playing, status: 'paused' }), [load(['/b'], 0, false)])
})

test('removing either duplicate of the playing path keeps playback on its nearest remaining occurrence', () => {
  const commands = editPlaybackCommands(['/b', '/a', '/c', '/a'], ['/b', '/c', '/a'], playing)
  assert.deepEqual(commands, [{ v: 1, type: 'loadPaths', paths: ['/b', '/c', '/a'], index: 2, play: false, keepPlaying: true }])
})

test('missing successors are skipped without wrapping to previous rows; empty/unplayable lists cannot replay stale engine audio', () => {
  assert.deepEqual(editPlaybackCommands(['/b', '/a', '/missing'], ['/b', '/missing'], playing, path => path !== '/missing'), [
    { v: 1, type: 'loadPaths', paths: ['/b', '/missing'], index: 1, play: false }, { v: 1, type: 'stop' }
  ])
  assert.equal(blocksMixtapePlayback([], 'play', () => true), true)
  assert.equal(blocksMixtapePlayback(['/gone'], 'next', () => false), true)
  assert.equal(blocksMixtapePlayback(['/back'], 'play', () => true), false)
  assert.equal(blocksMixtapePlayback([], 'load', () => false), false)
})

test('persisted row edits retain missing files and duplicates, never write audio; invalid edits and failed saves are atomic', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mixtape-edit-'))
  try {
    const file = join(dir, 'mixtapes.json')
    const audio = join(dir, 'song.wav')
    const missing = join(dir, 'missing.wav')
    writeFileSync(audio, 'audio')
    const store = new MixtapeStore(file)
    const m = store.create([audio, missing, audio])
    store.editRows(m.id, { type: 'move', index: 1, to: 0 })
    assert.deepEqual(new MixtapeStore(file).list()[0].paths, [missing, audio, audio])
    store.editRows(m.id, { type: 'remove', index: 1 })
    assert.deepEqual(new MixtapeStore(file).list()[0].paths, [missing, audio])
    assert.deepEqual(missingMixtapePaths(store.list()[0].paths, existsSync), [missing])
    writeFileSync(missing, 'returned')
    assert.deepEqual(missingMixtapePaths(store.list()[0].paths, existsSync), [])
    assert.throws(() => store.editRows(m.id, { type: 'remove', index: 8 }), /index/)
    const before = readFileSync(file, 'utf8')
    const failed = new MixtapeStore(file, { write: writeFileSync, rename: () => { throw Error('disk failure') } })
    assert.throws(() => failed.editRows(m.id, { type: 'remove', index: 0 }), /disk failure/)
    assert.deepEqual(failed.list(), store.list())
    assert.equal(readFileSync(file, 'utf8'), before)
    store.editRows(m.id, { type: 'remove', index: 1 })
    store.editRows(m.id, { type: 'remove', index: 0 })
    assert.deepEqual(new MixtapeStore(file).list()[0].paths, [])
    assert.equal(readFileSync(audio, 'utf8'), 'audio')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('playlist alone exposes edits, missing rows and artist; main validates the sender and updates the loaded list', () => {
  const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
  const main = source('../src/main/index.ts')
  assert.match(main, /ipcMain.handle\(MIXTAPE_EDIT_IPC.mixtapeEditRows/)
  assert.match(main, /e.sender !== playlist.win\?\.webContents/)
  assert.match(main, /editPlaybackCommands\(/)
  assert.match(main, /blocksMixtapePlayback[\s\S]*This Mixtape is empty[\s\S]*No Mixtape files can be played/)
  const rows = source('../src/renderer/src/views/TrackRows.tsx')
  assert.match(rows, /Unknown artist/)
  assert.match(rows, /onDragStart/)
  assert.match(rows, /Remove from Mixtape/)
  assert.match(rows, /missingPaths/)
  const view = source('../src/renderer/src/views/PlaylistView.tsx')
  assert.match(view, /This Mixtape is empty/)
  assert.match(view, /mixtapeEditRows/)
  assert.match(view, /rackPlay\(album.dir, i\)/)
})
