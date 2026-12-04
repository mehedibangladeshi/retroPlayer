import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { atomicFile } from '../src/main/atomicFile.ts'

test('image writes replace complete bytes and preserve existing images on a failed write', () => {
  const root = mkdtempSync(join(tmpdir(), 'atomic-image-'))
  const path = join(root, 'image.jpg')
  try {
    writeFileSync(path, 'old jpeg')
    atomicFile(path, Buffer.from('new jpeg'))
    assert.equal(readFileSync(path, 'utf8'), 'new jpeg')
    assert.deepEqual(readdirSync(root), ['image.jpg'])
    mkdirSync(path + '.tmp')
    assert.throws(() => atomicFile(path, Buffer.from('replacement')))
    assert.equal(readFileSync(path, 'utf8'), 'new jpeg')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
