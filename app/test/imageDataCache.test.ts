import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, unlinkSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { imageDataCache } from '../src/main/imageDataCache.ts'

test('hashed images are read and encoded only once across repeated flap state reads', () => {
  const reads: string[] = []
  const read = imageDataCache(file => { reads.push(file); return Buffer.from(file) }, () => true)
  const name = 'a'.repeat(32) + '.jpg'
  const page = read('/jflap', name)
  for (let i = 0; i < 100; i++) assert.equal(read('/jflap', name), page)
  assert.equal(read('/covers', name), 'data:image/jpeg;base64,' + Buffer.from('/covers/' + name).toString('base64'))
  assert.deepEqual(reads, ['/jflap/' + name, '/covers/' + name])
  assert.equal(read('/jflap', '../escape.jpg'), null)
  assert.equal(reads.length, 2)
})

test('a missing image can be recovered on a later read', () => {
  let missing = true
  const read = imageDataCache(() => { if (missing) throw Error('missing'); return Buffer.from('recovered') })
  const name = 'b'.repeat(32) + '.jpg'
  assert.equal(read('/jflap', name), null)
  missing = false
  assert.equal(read('/jflap', name), 'data:image/jpeg;base64,cmVjb3ZlcmVk')
})

test('an externally deleted cached image becomes missing on the next state read', () => {
  const root = mkdtempSync(join(tmpdir(), 'cached-image-'))
  const name = 'c'.repeat(32) + '.jpg'
  try {
    writeFileSync(join(root, name), 'image')
    const read = imageDataCache()
    assert.equal(read(root, name), 'data:image/jpeg;base64,aW1hZ2U=')
    unlinkSync(join(root, name))
    assert.equal(read(root, name), null)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
