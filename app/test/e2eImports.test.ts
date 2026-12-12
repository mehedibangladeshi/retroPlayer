import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

// The e2e scripts import these with plain Node (no '@shared' alias hook), so load them in a bare child process.
test('shared modules the e2e scripts import load under plain Node', () => {
  const urls = ['layout', 'chrome', 'shade'].map((m) => new URL(`../src/shared/${m}.ts`, import.meta.url).href)
  const code = `await Promise.all(${JSON.stringify(urls)}.map((u) => import(u)))`
  assert.doesNotThrow(() => execFileSync(process.execPath, ['--input-type=module', '-e', code], { stdio: 'pipe' }))
})
