import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeRack } from '../src/main/writeRack.ts'

test('rack persistence replaces one complete JSON document and propagates disk failures', () => {
  const root = mkdtempSync(join(tmpdir(), 'write-rack-'))
  const path = join(root, 'rack.json')
  try {
    const first = { sort: 'recent' as const, entries: [] }
    writeRack(path, first)
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), first)
    const next = { ...first, sort: 'custom' as const }
    writeRack(path, next)
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), next)
    mkdirSync(path + '.tmp')
    assert.throws(() => writeRack(path, first))
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), next)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
