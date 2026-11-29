import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerHooks } from 'node:module'
import { MixtapeStore } from '../src/main/mixtapeStore.ts'
import { foldResume, missingRackFolder, parseRack, record, resumePlan } from '../src/main/rack.ts'
registerHooks({ resolve(specifier, context, nextResolve) {
  if (context.parentURL?.endsWith('/main/mixtapes.ts') && specifier === './rack') return nextResolve('./rack.ts', context)
  return nextResolve(specifier, context)
} })
const { mixtapeAlbum, mixtapePlayCommands, syncMixtapeRack, removeMixtape, skippedNotice } = await import('../src/main/mixtapes.ts')

test('Mixtape store creates many, renames, preserves ordered duplicates across restart and deletes only lists', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mixtapes-'))
  try {
    const path = join(dir, 'mixtapes.json')
    const audio = join(dir, 'song.wav')
    writeFileSync(audio, 'audio')
    const store = new MixtapeStore(path)
    const a = store.create([audio, '/missing', audio])
    const b = store.create([])
    assert.equal(a.name, 'Mixtape 1')
    assert.equal(b.name, 'Mixtape 2')
    assert.notEqual(a.id, b.id)
    store.rename(a.id, 'Road trip')
    const reopened = new MixtapeStore(path)
    assert.deepEqual(reopened.list()[0], { ...a, name: 'Road trip' })
    reopened.delete(a.id)
    assert.deepEqual(new MixtapeStore(path).list(), [b])
    reopened.clear()
    assert.deepEqual(new MixtapeStore(path).list(), [])
    assert.equal(existsSync(audio), true)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('corrupt/malformed stores recover; failed atomic replacement keeps old disk and memory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mixtapes-'))
  try {
    const path = join(dir, 'mixtapes.json')
    writeFileSync(path, '{broken')
    assert.deepEqual(new MixtapeStore(path).list(), [])
    writeFileSync(path, JSON.stringify([{ id: '/folder', name: 'bad', paths: [] }]))
    assert.deepEqual(new MixtapeStore(path).list(), [])
    const calls: string[] = []
    const store = new MixtapeStore(path, { write: (p, data) => { calls.push(p); writeFileSync(p, data) }, rename: () => { throw Error('disk failure') } })
    const before = readFileSync(path, 'utf8')
    assert.throws(() => store.create(['/a']), /disk failure/)
    assert.deepEqual(calls, [path + '.tmp'])
    assert.equal(readFileSync(path, 'utf8'), before)
    assert.deepEqual(store.list(), [])
    const successful = new MixtapeStore(path)
    const kept = successful.create(['/kept'])
    const failing = new MixtapeStore(path, { write: writeFileSync, rename: () => { throw Error('disk failure') } })
    assert.throws(() => failing.clear(), /disk failure/)
    assert.deepEqual(failing.list(), [kept])
    assert.deepEqual(new MixtapeStore(path).list(), [kept])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

const mix = { id: 'mixtape:test', name: 'Road trip', paths: ['/missing', '/song', '/song'] }
const emptyRack = { sort: 'recent' as const, entries: [] }
test('Mixtape rack reconciles spines after restart, preserves kind and resume, never checks its id as a folder', () => {
  const f = syncMixtapeRack(emptyRack, [mix])
  assert.equal(f.entries[0].text, mix.name)
  assert.equal(f.entries[0].image, null)
  const restored = parseRack(JSON.parse(JSON.stringify(f)))
  assert.equal(restored.entries[0].kind, 'mixtape')
  assert.equal(record(restored, restored.entries[0], 3).entries[0].kind, 'mixtape')
  assert.equal(missingRackFolder(restored.entries[0], () => { throw Error('not a folder') }), false)
  assert.equal(missingRackFolder({ ...restored.entries[0], dir: '/gone', kind: undefined }, () => false), true)
  assert.deepEqual(syncMixtapeRack(restored, []).entries, [])
  assert.equal(record(emptyRack, { ...f.entries[0], dir: '' }, 1).entries.length, 0)
})

test('Mixtape play uses input positions, keeps missing files/duplicates, resumes and never loads an empty list', () => {
  assert.deepEqual(mixtapePlayCommands(mix), [{ v: 1, type: 'loadPaths', paths: mix.paths, index: 0, play: true }])
  assert.deepEqual(mixtapePlayCommands(mix, { index: 2, positionMs: 500 }), [
    { v: 1, type: 'loadPaths', paths: mix.paths, index: 2, play: false }, { v: 1, type: 'seek', positionMs: 500 }, { v: 1, type: 'play' }
  ])
  assert.deepEqual(mixtapePlayCommands({ ...mix, paths: [] }), [])
  assert.deepEqual(mixtapeAlbum(mix).tracks.map(t => t.path), mix.paths)
  assert.equal(skippedNotice(['/a', '/b']), '2 files could not be played')
  assert.equal(skippedNotice(undefined), null)
})

test('Mixtape removal names the cassette, cancellation does nothing, confirmation deletes the list', async () => {
  const calls: string[] = []
  assert.equal(await removeMixtape(mix, async name => { calls.push(name); return false }, id => { calls.push(id) }), false)
  assert.deepEqual(calls, ['Road trip'])
  assert.equal(await removeMixtape(mix, async () => true, id => { calls.push(id) }), true)
  assert.deepEqual(calls, ['Road trip', mix.id])
})

test('rack handlers wire Mixtape preview, play, confirmation and skipped notices; empty preview is readable', () => {
  const main = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8')
  assert.match(main, /missingRackFolder\(entry, existsSync\)/)
  assert.match(main, /return mixtapeAlbum\(mixtape\)/)
  assert.match(main, /mixtapePlayCommands\(mixtape,/)
  assert.match(main, /removeMixtape\(mixtape,/)
  assert.match(main, /skippedNotice\(evt.skipped\)/)
  const view = readFileSync(new URL('../src/renderer/src/views/RackView.tsx', import.meta.url), 'utf8')
  assert.match(view, /This Mixtape is empty/)
})

test('new Mixtape spines get the sync time for Recent; existing usage and resume survive restart', () => {
  const f = syncMixtapeRack(emptyRack, [mix], 1234)
  assert.equal(f.entries[0].lastUsed, 1234)
  const resumed = foldResume(f, mixtapeAlbum(mix), { v: 1, type: 'state', status: 'paused', positionMs: 500, durationMs: 1000,
    trackInfo: { path: '/song', title: 'Song', codec: 'wav', channels: 2, sampleRate: 44100 } })
  const reopened = syncMixtapeRack(parseRack(JSON.parse(JSON.stringify(resumed))), [mix], 9000)
  assert.equal(reopened.entries[0].lastUsed, 1234)
  assert.deepEqual(mixtapePlayCommands(mix, resumePlan(reopened.entries[0].resume, mix.paths)), [
    { v: 1, type: 'loadPaths', paths: mix.paths, index: 1, play: false },
    { v: 1, type: 'seek', positionMs: 500 }, { v: 1, type: 'play' }
  ])
})

test('Mixtape resume retains the saved occurrence of a duplicate path', () => {
  assert.deepEqual(resumePlan({ index: 2, path: '/song', positionMs: 500 }, mix.paths), { index: 2, positionMs: 500 })
})
