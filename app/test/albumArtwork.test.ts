import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AlbumArtwork } from '../src/main/albumArtwork.ts'

test('Mixtape artwork never inherits another album or a playing track cover, including after clear', () => {
  let cover: string | null = 'data:mix'
  const art = new AlbumArtwork(() => cover)
  art.playlist('/folder')
  art.artwork('data:track')
  assert.equal(art.playlist('mixtape:mix').cover, 'data:mix')
  cover = null
  assert.equal(art.edited('mixtape:mix', null)?.cover, null)
  assert.equal(art.artwork('data:track').cover, null)
})

test('restore before playback: custom cover is published even when the engine emits no artwork', () => {
  const art = new AlbumArtwork((dir) => dir === '/a' ? 'data:custom-a' : null)
  assert.deepEqual(art.playlist('/a'), { v: 1, type: 'artwork', cover: 'data:custom-a' })
})

test('album switches with identical original art select each custom cover and preserve the engine fallback', () => {
  const covers = new Map([['/a', 'data:custom-a'], ['/b', 'data:custom-b']])
  const art = new AlbumArtwork((dir) => covers.get(dir ?? '') ?? null)
  art.playlist('/a')
  assert.equal(art.artwork('data:original').cover, 'data:custom-a')
  // No further artwork event: the engine deduplicates identical covers across albums.
  assert.equal(art.playlist('/b').cover, 'data:custom-b')
  assert.equal(art.playlist('/plain').cover, 'data:original')
  assert.equal(art.playlist(null).cover, null)
  assert.equal(art.artwork(null).cover, null)
})

test('clearing the playlist clears the engine artwork fallback and replay cache', () => {
  const art = new AlbumArtwork(() => null)
  art.playlist('/a')
  art.artwork('data:old-engine')
  assert.deepEqual(art.playlist(null), { v: 1, type: 'artwork', cover: null })
  assert.equal(art.event?.cover, null)
  assert.equal(art.playlist('/without-art').cover, null)
})

test('save from either editor updates live artwork and late-window replay, including before any engine artwork', () => {
  let cover: string | null = null
  const art = new AlbumArtwork(() => cover)
  art.playlist('/a')
  cover = 'data:saved'
  assert.deepEqual(art.edited('/a', 'data:folder'), { v: 1, type: 'artwork', cover: 'data:saved' })
  assert.equal(art.event?.cover, 'data:saved') // replayed after Sidecar.resendState
  art.artwork('data:track')
  assert.equal(art.event?.cover, 'data:saved')
})

test('rack edit while another album or nothing is loaded waits until the edited album is shown', () => {
  for (const playing of ['/other', null]) {
    const covers = new Map<string, string>()
    const art = new AlbumArtwork((dir) => covers.get(dir ?? '') ?? null)
    art.playlist(playing)
    art.artwork('data:original')
    const before = art.event
    covers.set('/edited', 'data:rack-edit')
    assert.equal(art.edited('/edited', 'data:folder'), null)
    assert.equal(art.event, before)
    assert.equal(art.playlist('/edited').cover, 'data:rack-edit')
  }
})

test('Reset returns to the folder cover or no cover in live and replayed artwork', () => {
  for (const folder of ['data:folder', null]) {
    let cover: string | null = 'data:custom'
    const art = new AlbumArtwork(() => cover)
    art.playlist('/a')
    cover = null
    assert.equal(art.edited('/a', folder)?.cover, folder)
    assert.equal(art.event?.cover, folder)
    assert.equal(art.playlist('/a').cover, folder)
  }
})

test('Reset restores the original engine cover even when folder art differs, without flipping on replay', () => {
  let cover: string | null = null
  const art = new AlbumArtwork(() => cover)
  art.playlist('/a')
  assert.equal(art.artwork('data:embedded').cover, 'data:embedded')
  cover = 'data:custom'
  assert.equal(art.edited('/a', 'data:folder')?.cover, 'data:custom')
  cover = null
  assert.equal(art.edited('/a', 'data:folder')?.cover, 'data:embedded')
  assert.equal(art.event?.cover, 'data:embedded')
  assert.equal(art.playlist('/a').cover, 'data:embedded')
})

test('missing custom file and single-file playback keep the engine artwork fallback', () => {
  const art = new AlbumArtwork(() => null)
  art.playlist('/missing-cover-file')
  assert.equal(art.artwork('data:track').cover, 'data:track')
  art.playlist(null)
  assert.equal(art.artwork('data:single').cover, 'data:single')
})

test('engine restart clears synthetic artwork and its original-image fallback', () => {
  const art = new AlbumArtwork((dir) => dir === '/a' ? 'data:custom' : null)
  art.playlist('/a')
  art.artwork('data:old-engine')
  assert.deepEqual(art.reset(), { v: 1, type: 'artwork', cover: null })
  assert.equal(art.event?.cover, null)
  assert.equal(art.playlist('/plain').cover, null)
})
