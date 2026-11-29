import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerHooks } from 'node:module'
import { MixtapeStore, parseMixtapes } from '../src/main/mixtapeStore.ts'
import { foldResume, missingRackFolder, parseRack, record, resumePlan } from '../src/main/rack.ts'
registerHooks({ resolve(specifier, context, nextResolve) {
  if (context.parentURL?.endsWith('/main/mixtapes.ts') && specifier === './rack') return nextResolve('./rack.ts', context)
  return nextResolve(specifier, context)
} })
const { mixtapeAlbum, mixtapePlayCommands, syncMixtapeRack, removeMixtape, skippedNotice } = await import('../src/main/mixtapes.ts')

test('Mixtape metadata loads legacy records, validates cover names and persists edits atomically', () => {
  assert.deepEqual(parseMixtapes([{ id: 'mixtape:old', name: 'Old', paths: [] }]), [{ id: 'mixtape:old', name: 'Old', paths: [] }])
  assert.equal(parseMixtapes([{ id: 'mixtape:old', name: 'Old', paths: [], cover: '../bad.jpg' }])[0].cover, undefined)
  const dir = mkdtempSync(join(tmpdir(), 'mixtape-metadata-'))
  try {
    const file = join(dir, 'mixtapes.json')
    const store = new MixtapeStore(file)
    const mix = store.create(['/song', '/song'])
    store.editMetadata(mix.id, { name: ' Road trip ', cover: 'aaaaaaaa.jpg' })
    assert.deepEqual(new MixtapeStore(file).list(), [{ ...mix, name: 'Road trip', cover: 'aaaaaaaa.jpg' }])
    assert.throws(() => store.editMetadata(mix.id, { name: '  ' }))
    assert.throws(() => store.editMetadata(mix.id, { cover: '../bad.jpg' }))
    assert.throws(() => store.editMetadata('mixtape:gone', { name: 'Gone' }))
    const failing = new MixtapeStore(file, { write: writeFileSync, rename: () => { throw Error('disk failure') } })
    assert.throws(() => failing.editMetadata(mix.id, { name: 'Lost' }), /disk failure/)
    assert.equal(failing.list()[0].name, 'Road trip')
    store.editMetadata(mix.id, { cover: null })
    assert.deepEqual(new MixtapeStore(file).list(), [{ ...mix, name: 'Road trip' }])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('Mixtape playing metadata preserves engine track labels and uses its own title and cover', async () => {
  const { playingMixtapeAlbum, mixtapePageDir } = await import('../src/main/mixtapes.ts')
  const mix = { id: 'mixtape:mix', name: 'Road trip', paths: ['/a/song'], cover: 'aaaaaaaa.jpg' }
  const engine = { dir: '', title: null, artist: null, year: null, cover: null, tracks: [{ path: '/a/song', title: 'Tagged song', artist: 'Singer', durationMs: 1000, trackNo: null }] }
  const album = playingMixtapeAlbum(engine, mix, 'data:cover')
  assert.equal(album.title, 'Road trip')
  assert.equal(album.cover, 'data:cover')
  assert.deepEqual(album.tracks, engine.tracks)
  assert.equal(engine.dir, '')
  assert.equal(mixtapePageDir(mix.id, '/a/song'), '/a')
  assert.equal(mixtapePageDir(mix.id, '/b/song'), '/b')
  assert.equal(mixtapePageDir(mix.id, null), null)
  assert.equal(mixtapePageDir('/album', '/other/song'), '/album')
})

test('Mixtape metadata wiring republishes playlist on save and replays the current collection to late windows', () => {
  const main = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8')
  assert.match(main, /mixtapeStore\.editMetadata\(plan.dir,/)
  assert.match(main, /playingMixtapeAlbum\(sessionAlbum,/)
  assert.match(main, /mixtapePageDir\(nowPlaying, playingTrackPath\)/)
  assert.match(main, /evt\.type === 'state'[\s\S]*targetFlap\(\)/)
  assert.equal((main.match(/replayPlayingAlbum\(w\)/g) ?? []).length, 3)
  const view = readFileSync(new URL('../src/renderer/src/views/AlbumView.tsx', import.meta.url), 'utf8')
  assert.match(view, /clearAlbumCover\(\)/)
  assert.match(view, /lyrics\.path === trackInfo\?\.path/)
})

test('player shows the playing Mixtape title and cover from shared engine state', () => {
  const view = readFileSync(new URL('../src/renderer/src/views/CassettePlayer.tsx', import.meta.url), 'utf8')
  assert.match(view, /album, artwork/)
  assert.match(view, /album\?\.dir\.startsWith\('mixtape:'\)/)
  assert.match(view, /mixtape \? album\?\.title/)
  assert.match(view, /mixtape && artwork && <img/)
  assert.match(view, /src=\{artwork\}/)
})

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
  assert.match(main, /return previewMixtape\(mixtape\)/)
  assert.match(main, /type: 'scanPaths', paths/)
  assert.match(main, /evt\.type === 'pathsInfo'\) mixtapeScans\.answer\(evt\.paths, evt\.tracks\)/)
  assert.match(main, /mixtapeScans\.reset\(\)/)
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

test('Mixtape display overlays stored order including missing rows and duplicated engine metadata', async () => {
  const { playingMixtapeAlbum } = await import('../src/main/mixtapes.ts')
  const track = { path: '/song', title: 'Tagged', artist: 'Artist', durationMs: 1000, trackNo: null }
  const album = playingMixtapeAlbum({ ...mixtapeAlbum(mix), tracks: [track] }, mix, null)
  assert.deepEqual(album.tracks.map(t => t.path), mix.paths)
  assert.equal(album.tracks[1].artist, 'Artist')
  assert.equal(album.tracks[2].title, 'Tagged')
})

test('Mixtape preview merges scanned metadata by path and keeps skipped, missing and duplicate rows', async () => {
  const { mixtapePreview } = await import('../src/main/mixtapes.ts')
  const tagged = { path: '/b/02 B Track 2.wav', title: '02 B Track 2', artist: 'Singer', trackNo: 2, durationMs: 1000 }
  const m = { id: 'mixtape:preview', name: 'Preview', paths: ['/missing.wav', tagged.path, '/skipped.wav', tagged.path] }
  const preview = mixtapePreview(async paths => {
    assert.deepEqual(paths, m.paths)
    return [tagged]
  })
  const album = await preview(m)
  assert.deepEqual(album.tracks, [mixtapeAlbum(m).tracks[0], tagged, mixtapeAlbum(m).tracks[2], tagged])
  assert.equal(album.cover, null)
})

test('Mixtape preview caches unchanged lists, shares pending scans and rescans changed order', async () => {
  const { mixtapePreview } = await import('../src/main/mixtapes.ts')
  const calls: string[][] = []
  const preview = mixtapePreview(async paths => { calls.push(paths); return [] })
  const m = { id: 'mixtape:preview', name: 'First', paths: ['/a.wav', '/b.wav'] }
  await Promise.all([preview(m), preview({ ...m, paths: [...m.paths] })])
  assert.equal((await preview({ ...m, name: 'Renamed' })).title, 'Renamed')
  assert.deepEqual(calls, [m.paths])
  await preview({ ...m, paths: [...m.paths].reverse() })
  await preview({ ...m, id: 'mixtape:other' })
  assert.deepEqual(calls, [m.paths, [...m.paths].reverse(), m.paths])
})

test('Mixtape preview scans only the first 200 paths and falls back on timeout or failure', async () => {
  const { mixtapePreview } = await import('../src/main/mixtapes.ts')
  const m = { id: 'mixtape:large', name: 'Large', paths: Array.from({ length: 201 }, (_, i) => `/song${i}.wav`) }
  const preview = mixtapePreview(async paths => {
    assert.deepEqual(paths, m.paths.slice(0, 200))
    return null
  })
  assert.deepEqual(await preview(m), mixtapeAlbum(m))
  assert.deepEqual(await mixtapePreview(async () => { throw Error('scan failed') })(m), mixtapeAlbum(m))
  let emptyScans = 0
  assert.deepEqual(await mixtapePreview(async () => { emptyScans++; return [] })({ ...m, paths: [] }), mixtapeAlbum({ ...m, paths: [] }))
  assert.equal(emptyScans, 0)
  const scanned = await mixtapePreview(async paths => paths.map(path => ({ path, title: 'Tagged', artist: 'Artist', trackNo: 1, durationMs: 1 })))(m)
  assert.equal(scanned.tracks[199].title, 'Tagged')
  assert.equal(scanned.tracks[200].title, 'song200.wav')
  const duplicateBeyondCap = { ...m, paths: [...m.paths.slice(0, 200), m.paths[0]] }
  const duplicatePreview = await mixtapePreview(async paths => paths.map(path => ({ path, title: 'Tagged', artist: 'Artist', trackNo: 1, durationMs: 1 })))(duplicateBeyondCap)
  assert.equal(duplicatePreview.tracks[0].title, 'Tagged')
  assert.equal(duplicatePreview.tracks[200].title, 'song0.wav')
})


test('playlist-only Mixtape edits retain the playing source album for J-Flap', async () => {
  const { playlistTrackPath, mixtapePageDir } = await import('../src/main/mixtapes.ts')
  const album = mixtapeAlbum({ id: 'mixtape:edit', name: 'Edited', paths: ['/music/album/song.wav'] })
  assert.equal(mixtapePageDir(album.dir, playlistTrackPath(album, '/music/album/song.wav')), '/music/album')
  assert.equal(playlistTrackPath(album, '/other/song.wav'), null)
  assert.equal(playlistTrackPath(null, '/music/album/song.wav'), null)
  assert.equal(playlistTrackPath(album, null), null)
})
