import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/renderer/src/views/RackView.css', import.meta.url), 'utf8')
const text = css.match(/\.rk-spine-text\s*\{([^}]*)\}/)?.[1] ?? ''

test('spine title starts just below the edit icon and keeps the existing bottom inset', () => {
  // Icon top + size = 0.6 * --sw; leave another 0.1 * --sw as a gap.
  assert.match(text, /top:\s*calc\(var\(--sw\)\s*\*\s*0\.7\)/)
  assert.match(text, /bottom:\s*6\.3%/)
  assert.doesNotMatch(text, /(?:^|;)\s*height\s*:/)
})

test('spine title leaves vertical inline alignment to the shared style and preserves ellipsis', () => {
  assert.match(text, /position:\s*absolute/)
  assert.match(text, /writing-mode:\s*vertical-rl/)
  assert.doesNotMatch(text, /(?:text-align|display|justify-content)\s*:/)
  assert.match(text, /white-space:\s*nowrap/)
  assert.match(text, /overflow:\s*hidden/)
  assert.match(text, /text-overflow:\s*ellipsis/)
})
