import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRack, parseAlbumCustom, editAlbum } from '../src/main/rack.ts'

const entry = { dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1 }
test('text pages round trip in creation order; invalid, blank and excess pages are discarded', () => {
  const pages = [{ type: 'text', title: ' Title ', description: ' Body ' }, { type: 'text', description: 'Only description' }, { type: 'text', title: 'Only title' }]
  const rack = parseRack({ entries: [{ ...entry, custom: { pages } }] })
  assert.deepEqual(rack.entries[0].custom?.pages, [{ type: 'text', title: 'Title', description: 'Body' }, { type: 'text', description: 'Only description' }, { type: 'text', title: 'Only title' }])
  assert.deepEqual(parseRack(JSON.parse(JSON.stringify(rack))), rack)
  assert.equal(parseAlbumCustom({ pages: [{ type: 'text', title: ' '.repeat(2) }, { type: 'text', title: 'x'.repeat(61) }, { type: 'text', description: 'x'.repeat(1201) }] }), undefined)
  assert.equal(parseAlbumCustom({ pages: Array(6).fill({ type: 'text', title: 'x'.repeat(60), description: 'x'.repeat(1200) }) })?.pages?.length, 5)
  assert.deepEqual(editAlbum(rack, '/a', entry, 'blue', {}).entries[0].custom?.pages, rack.entries[0].custom?.pages)
})

test('description limit is 1200 characters', async () => {
  const { textPage } = await import('../src/shared/jFlapText.ts')
  assert.ok(textPage({ type: 'text', description: 'x'.repeat(1200) }))
  assert.equal(textPage({ type: 'text', description: 'x'.repeat(1201) }), undefined)
})
