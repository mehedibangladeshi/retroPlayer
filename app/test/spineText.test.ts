import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spineTextStyle } from '../src/shared/spineStyle.ts'

const view = readFileSync(new URL('../src/renderer/src/views/RackView.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/renderer/src/views/RackView.css', import.meta.url), 'utf8')

test('rack spine text uses the saved style through a React style object', () => {
  const importPattern = /import\s*\{\s*spineTextStyle\s*\}\s*from\s*['"]@shared\/spineStyle['"]/
  assert.match(view, importPattern)
  assert.match(view, /<span\s+className="rk-spine-text"\s+style=\{spineTextStyle\(s\.style(?:, s\.ink)?\)\}><SpineTitle\s+text=\{s\.text\}\s*\/>\s*<\/span>/)
  assert.doesNotMatch(view, /dangerouslySetInnerHTML/)
})

test('rack spine text spans the label area and scales with saved size', () => {
  const rule = css.match(/\.rk-spine-text\s*\{([^}]*)\}/)?.[1]
  assert.ok(rule)
  assert.match(rule, /(?:^|;)\s*top:\s*calc\(var\(--sw\)\s*\*\s*0\.7\)\s*;/)
  assert.match(rule, /(?:^|;)\s*bottom:\s*6\.3%\s*;/)
  assert.doesNotMatch(rule, /(?:^|;)\s*height\s*:/)
  assert.doesNotMatch(rule, /max-height\s*:/)
  assert.match(rule, /font-size:\s*calc\(var\(--sw\)\s*\*\s*0\.34\s*\*\s*var\(--spine-scale,\s*1\)\)/)
})

test('an album without a saved style centers its spine text', () => {
  assert.equal(spineTextStyle(undefined).textAlign, 'center')
})
