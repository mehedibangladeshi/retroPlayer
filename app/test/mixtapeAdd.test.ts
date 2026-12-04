import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MixtapeStore } from '../src/main/mixtapeStore.ts'
import { MAX_LOAD_PATHS } from '../src/shared/protocol.ts'

test('add creates with the track, appends in order including own-row duplicates, and persists', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mixtape-add-'))
  try {
    const file = join(dir, 'mixtapes.json')
    const store = new MixtapeStore(file)
    const first = store.addTrack('/album/song.wav', null)
    assert.equal(first.name, 'Mixtape 1')
    assert.deepEqual(first.paths, ['/album/song.wav'])
    store.addTrack('/other/song.flac', first.id)
    const added = store.addTrack('/album/song.wav', first.id)
    assert.deepEqual(added.paths, ['/album/song.wav', '/other/song.flac', '/album/song.wav'])
    added.paths.push('/external-mutation')
    assert.deepEqual(new MixtapeStore(file).list(), store.list())
    assert.equal(store.list()[0].paths.length, 3)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('new names count up and skip existing names, including renamed mixtapes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mixtape-names-'))
  try {
    const store = new MixtapeStore(join(dir, 'mixtapes.json'))
    store.create([], 'Mixtape 2')
    const first = store.addTrack('/a', null)
    assert.equal(first.name, 'Mixtape 1')
    assert.equal(store.addTrack('/b', null).name, 'Mixtape 3')
    store.rename(first.id, 'Mixtape 4')
    assert.equal(store.addTrack('/c', null).name, 'Mixtape 1')
    assert.equal(store.addTrack('/d', null).name, 'Mixtape 5')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('invalid paths, unknown targets and capacity overflow leave the store unchanged', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mixtape-invalid-'))
  try {
    const file = join(dir, 'mixtapes.json')
    const store = new MixtapeStore(file)
    const full = store.create(Array(MAX_LOAD_PATHS).fill('/song'))
    const before = readFileSync(file, 'utf8')
    assert.throws(() => store.addTrack('/song', full.id), /full/i)
    assert.throws(() => store.addTrack('/song', 'mixtape:gone'), /not found/i)
    for (const path of ['', '/bad\0path']) assert.throws(() => store.addTrack(path, null), /invalid/i)
    assert.equal(readFileSync(file, 'utf8'), before)
    assert.deepEqual(store.list(), [full])
    const failing = new MixtapeStore(file, { write: writeFileSync, rename: () => { throw Error('disk failure') } })
    // A non-full target exercises append's atomic write failure.
    store.delete(full.id)
    const target = store.create(['/kept'])
    const failingAppend = new MixtapeStore(file, { write: writeFileSync, rename: () => { throw Error('disk failure') } })
    assert.throws(() => failingAppend.addTrack('/new', target.id), /disk failure/)
    assert.deepEqual(failingAppend.list(), [target])
    assert.deepEqual(new MixtapeStore(file).list(), [target])
    assert.throws(() => failing.addTrack('/new', null), /disk failure/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('shared rows expose an independent accessible menu and main validates and publishes additions', () => {
  const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
  const rows = read('../src/renderer/src/views/TrackRows.tsx')
  assert.match(rows, /Add to Mixtape/)
  assert.match(rows, /New mixtape…/)
  assert.match(rows, /role="menu"/)
  assert.match(rows, /role="menuitem"/)
  assert.match(rows, /Escape/)
  assert.match(rows, /pointerdown/)
  assert.match(rows, /createPortal/)
  assert.match(rows, /mixtapeAddTrack/)
  const rack = read('../src/renderer/src/views/RackView.tsx')
  assert.match(rack, /Mixtape additions from any window refresh the open preview/)
  const main = read('../src/main/index.ts')
  assert.match(main, /ipcMain.handle\(IPC.mixtapeAddTrack/)
  assert.match(main, /mixtapeStore.addTrack\(/)
  assert.match(main, /setRack\(syncMixtapeRack\(rackFile, mixtapeStore.list\(\)\)\)/)
})
