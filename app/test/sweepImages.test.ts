import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sweepImages } from '../src/main/sweepImages.ts'
import type { RackFile } from '../src/main/rack.ts'

test('successful rack replacement/removal/clear reclaims only unreferenced hashed JPEGs', () => {
  const root = mkdtempSync(join(tmpdir(), 'sweep-images-'))
  const covers = join(root, 'covers'), jflap = join(root, 'jflap')
  const name = (c: string) => c.repeat(32) + '.jpg'
  try {
    mkdirSync(covers); mkdirSync(jflap)
    for (const dir of [covers, jflap]) for (const file of [name('a'), name('b'), name('c'), 'keep.txt']) writeFileSync(join(dir, file), 'jpeg')
    const rack: RackFile = { sort: 'recent', entries: [{ dir: '/a', text: 'A', bg: '#123456', ink: '#ffffff', image: null, lastUsed: 1, custom: {
      cover: name('a'), pages: [{ type: 'image', image: name('b'), source: name('c'), crop: { x: 0, y: 0, width: 1, height: 1 } }]
    } }] }
    sweepImages(rack, covers, jflap)
    assert.deepEqual(readdirSync(covers).sort(), [name('a'), 'keep.txt'].sort())
    assert.deepEqual(readdirSync(jflap).sort(), [name('b'), name('c'), 'keep.txt'].sort())
    sweepImages({ ...rack, entries: [] }, covers, jflap)
    assert.deepEqual(readdirSync(covers), ['keep.txt'])
    assert.deepEqual(readdirSync(jflap), ['keep.txt'])
    assert.doesNotThrow(() => sweepImages(rack, join(root, 'missing'), jflap))
  } finally { rmSync(root, { recursive: true, force: true }) }
})
