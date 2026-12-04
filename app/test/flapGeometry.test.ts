import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { flapGeometry, FLAP_OLD_BAR } from '../src/shared/flapGeometry.ts'

const css = readFileSync(new URL('../src/renderer/src/views/JFlapView.css', import.meta.url), 'utf8')
const rule = (selector: string): string => css.split('}').map(c => c.trim()).find(c => c.startsWith(selector + ' {')) ?? ''
const px = (body: string, prop: string): number => Number(new RegExp(`(?:^|[{;\\s])${prop}:\\s*(\\d+(?:\\.\\d+)?)px`).exec(body)?.[1])

for (const H of [434, 600, 828]) test(`border is thicker, inside the window and paid by the bottom gap (window height ${H})`, () => {
  const g = flapGeometry(H)
  const oldPage = H - FLAP_OLD_BAR
  assert.ok(g.page >= oldPage, 'page area not smaller than today')
  assert.ok(g.bar < FLAP_OLD_BAR, 'bar is shorter')
  assert.ok(g.bottomGap > 0, 'spare bottom space exists')
  assert.ok(g.borderBottom > 2 * (oldPage / 794), 'bottom border thicker than today')
  assert.equal(g.bar + g.page + g.bottomGap, H, 'spread ends exactly at the window bottom')
  assert.ok(g.borderBottom <= 2 * (oldPage / 794) + g.bottomGap + 1e-9, 'extra border comes only from the gap')
})

test('J-Flap text is bigger than before', () => {
  assert.ok(px(rule('.jf-text p'), 'font-size') > 19)
  assert.ok(px(rule('.jf-text h3'), 'font-size') > 42)
  assert.ok(px(rule('.jf-text.title-only h3'), 'font-size') > 62)
  assert.ok(px(rule('.jf-text.desc-only p'), 'font-size') > 21)
  assert.match(rule('.jf-text'), /overflow-y: auto/)
})

test('accent button is the same size as the close button; no minimize', () => {
  const chrome = rule('.jf-chrome'), accent = rule('.jf-palette-button')
  assert.equal(px(chrome, 'width'), px(accent, 'width'))
  assert.equal(px(chrome, 'height'), px(accent, 'height'))
  assert.ok(px(chrome, 'top') < 12, 'moved up')
  assert.doesNotMatch(css, /\.jf-min/)
  assert.doesNotMatch(readFileSync(new URL('../src/renderer/src/views/JFlapView.tsx', import.meta.url), 'utf8'), /jf-min/)
})
