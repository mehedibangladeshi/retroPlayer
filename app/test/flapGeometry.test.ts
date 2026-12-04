import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { flapGeometry, flapMoveTarget, flapShownPages, flapSelect, flapClamp, flapSettle, flapScrollLeft, flapPageKey, FLAP_BAR, FLAP_BORDER } from '../src/shared/flapGeometry.ts'

const css = readFileSync(new URL('../src/renderer/src/views/JFlapView.css', import.meta.url), 'utf8')
const rule = (selector: string): string => css.split('}').map(c => c.trim()).find(c => c.startsWith(selector + ' {')) ?? ''
const px = (body: string, prop: string): number => Number(new RegExp(`(?:^|[{;\\s])${prop}:\\s*(\\d+(?:\\.\\d+)?)px`).exec(body)?.[1])

for (const H of [434, 600, 828]) test(`border is equal on all four edges and the page area stays the same (window height ${H})`, () => {
  const g = flapGeometry(H)
  assert.equal(g.bar + g.border + g.page + g.border, H, 'window = bar + border + page + border')
  assert.ok(g.border >= 8, 'thick border')
  assert.equal(g.scale, g.page / 794)
  // Growing the window by the border and bar leaves the page area exactly as the main process sized it.
  assert.equal(flapGeometry(g.page + FLAP_BAR + 2 * FLAP_BORDER).page, g.page)
})

test('shown pages go up to the maximum while a visible window caps at three elsewhere', () => {
  assert.equal(flapShownPages(false, 5, true), 0)
  assert.equal(flapShownPages(true, 0, false), 1)
  assert.equal(flapShownPages(true, 3, true), 4)
  assert.equal(flapShownPages(true, 4, true), 5)
  assert.equal(flapShownPages(true, 5, true), 5)
})

test('move target: null at the ends, neighbour index otherwise', () => {
  assert.equal(flapMoveTarget(0, 3, -1), null)
  assert.equal(flapMoveTarget(2, 3, 1), null)
  assert.equal(flapMoveTarget(1, 3, -1), 0)
  assert.equal(flapMoveTarget(1, 3, 1), 2)
  assert.equal(flapMoveTarget(0, 1, 1), null)
  assert.equal(flapMoveTarget(4, 3, -1), null, 'selection beyond the pages')
})

test('select ignores the blank next page and clamps', () => {
  assert.equal(flapSelect(2, 3), 2)
  assert.equal(flapSelect(3, 3), null)
  assert.equal(flapSelect(-1, 3), null)
  assert.equal(flapClamp(4, 3), 2)
  assert.equal(flapClamp(1, 0), 0)
})

const T = (t: string) => ({ type: 'text' as const, title: t })
test('settle: waits for a new revision, then follows the moved page or falls back', () => {
  const before = [T('a'), T('b'), T('c')]
  const pending = { from: 1, target: 0, revision: 4, keys: before.map(flapPageKey) }
  assert.equal(flapSettle(pending, 4, before), null, 'same revision: still pending')
  assert.equal(flapSettle(pending, 5, [T('b'), T('a'), T('c')]), 0, 'moved as expected')
  assert.equal(flapSettle(pending, 5, before), 1, 'refused: keep selection')
  assert.equal(flapSettle(pending, 5, [T('a')]), 0, 'pages shrank: clamp')
})

test('scroll left brings the selected page into view with the least movement', () => {
  const step = 792 * 0.5, w = 794 * 0.5, view = 3 * step
  assert.equal(flapScrollLeft(0, 100, view, 0.5), 0)
  assert.equal(flapScrollLeft(4, 0, view, 0.5), 4 * step + w - view)
  assert.equal(flapScrollLeft(2, 2 * step, view, 0.5), 2 * step, 'already visible')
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
