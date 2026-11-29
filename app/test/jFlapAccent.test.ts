import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coverColours, albumAccent } from '../src/shared/jFlapAccent.ts'

// Repeat four pixels per sample, as the mockup samples every fourth pixel.
const pixels = (...colours: number[][]): Uint8Array => new Uint8Array(colours.flatMap(c => Array.from({ length: 4 }, () => c).flat()))
test('cover quantization scores population and saturation, separates RGB neighbours and tones on graphite', () => {
  assert.deepEqual(coverColours(pixels([255, 0, 0, 255], [250, 0, 0, 255], [0, 255, 0, 255])), ['#ea3e3e', '#3eea3e'])
  // Equal population and saturation: very dark red is penalized, bright green wins.
  assert.deepEqual(coverColours(pixels([20, 0, 0, 255], [0, 255, 0, 255])), ['#3eea3e', '#ea3e3e'])
  // Equal scoring buckets use numeric quantization keys, independent of encounter order.
  assert.deepEqual(coverColours(pixels([255, 0, 0, 255], [0, 0, 255, 255])), ['#3e3eea', '#ea3e3e'])
  assert.deepEqual(coverColours(pixels([0, 0, 255, 255], [255, 0, 0, 255])), ['#3e3eea', '#ea3e3e'])
})
test('quantization enforces five swatches, RGB distance and both saturation/lightness tone limits', () => {
  assert.deepEqual(coverColours(pixels([255, 0, 0, 255], [224, 40, 0, 255])), ['#ea3e3e'])
  assert.deepEqual(coverColours(pixels([255, 240, 240, 255])), ['#f07575'])
  assert.deepEqual(coverColours(pixels([150, 130, 130, 255])), ['#c46464'])
  assert.deepEqual(coverColours(pixels([200, 100, 100, 255])), ['#c86464'])
  assert.deepEqual(coverColours(pixels([255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 0, 255], [255, 0, 255, 255], [0, 255, 255, 255])), ['#3e3eea', '#3eea3e', '#3eeaea', '#ea3e3e', '#ea3eea'])
  assert.deepEqual(coverColours(pixels([150, 130, 130, 255], [150, 130, 130, 255], [150, 130, 130, 255], [150, 130, 130, 255], [0, 0, 255, 255])), ['#c46464', '#3e3eea'])
})
test('empty, transparent and grayscale covers use teal; explicit colours override future cover samples', () => {
  for (const data of [new Uint8Array(), pixels([255, 0, 0, 0]), pixels([0, 0, 0, 255], [128, 128, 128, 255], [255, 255, 255, 255])]) {
    assert.deepEqual(coverColours(data), [])
    assert.equal(albumAccent(undefined, coverColours(data)), '#42c3e6')
  }
  assert.equal(albumAccent(undefined, ['#ea3e3e']), '#ea3e3e')
  assert.equal(albumAccent(undefined, ['#3eea3e']), '#3eea3e')
  assert.equal(albumAccent('#123456', ['#ea3e3e']), '#123456')
})

import { parseAlbumCustom, parseRack, editAlbum } from '../src/main/rack.ts'
import type { FlapState } from '../src/shared/jFlap.ts'
import { saveFlapAccent } from '../src/main/jFlapAccent.ts'
const entry = { dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1 }
test('accent saves validate scope and colour, persist per album, and preserve independent customization', () => {
  const pages = [{ type: 'text', title: 'Notes' }]
  const rack = parseRack({ entries: [{ ...entry, custom: { pages, spineColor: '#112233' } }, { ...entry, dir: '/b' }] })
  const state: FlapState = { dir: '/a', open: true, eligible: true, revision: 2, draft: null, reveal: false, message: null, pages: [] }
  const arg = { dir: '/a', revision: state.revision, colour: '#AB12EF' }
  const next = saveFlapAccent(rack, state, true, arg)
  assert.deepEqual(next.entries[0].custom, { pages, spineColor: '#112233', accent: '#ab12ef' })
  assert.equal(next.entries[1].custom, undefined)
  assert.deepEqual(parseRack(JSON.parse(JSON.stringify(next))), next)
  assert.equal(editAlbum(next, '/a', entry, 'blue', {}).entries[0].custom?.accent, '#ab12ef')
  for (const colour of ['red', '#abc', '#12345678', 'url(x)', '', 42, undefined]) {
    assert.throws(() => saveFlapAccent(rack, state, true, { ...arg, colour }))
    assert.equal(parseAlbumCustom({ accent: colour }), undefined)
  }
  assert.throws(() => saveFlapAccent(rack, state, false, arg))
  assert.throws(() => saveFlapAccent(rack, state, true, { ...arg, dir: '/b' }))
  assert.throws(() => saveFlapAccent(rack, state, true, { ...arg, revision: -1 }))
  assert.throws(() => saveFlapAccent(rack, { ...state, open: false }, true, arg))
  const reset = saveFlapAccent(next, state, true, { ...arg, colour: null })
  assert.deepEqual(reset.entries[0].custom, rack.entries[0].custom)
})
