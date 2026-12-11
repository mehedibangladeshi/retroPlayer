import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitTitle } from '../src/shared/titleFit.ts'
import { CUSTOM_DESIGNS, TITLE_BOXES, BOX_COLOURS, chooseInk, titleInkFor } from '../src/shared/cassettes.ts'
import { CASSETTE } from '../src/shared/layout.ts'

test('fitTitle: fits on one line at the normal size', () => {
  assert.deepEqual(fitTitle({ textWidthAtBase: 200, boxW: 300, boxH: 23 }), { fontPx: 19, lines: 1, ellipsis: false })
})

test('fitTitle: a tall box wraps to two smaller lines', () => {
  const r = fitTitle({ textWidthAtBase: 450, boxW: 300, boxH: 45 })
  assert.equal(r.lines, 2)
  assert.ok(r.fontPx < 19 && r.fontPx >= 12)
  assert.ok(2 * r.fontPx * 1.2 <= 45)
})

test('fitTitle: a short box shrinks to one line', () => {
  const r = fitTitle({ textWidthAtBase: 400, boxW: 300, boxH: 23 })
  assert.equal(r.lines, 1)
  assert.ok(r.fontPx < 19 && r.fontPx >= 9)
  assert.ok((400 * r.fontPx) / 19 <= 300 + 0.5)
})

test('fitTitle: a thin box caps the size by height; hopeless text gets an ellipsis at the minimum', () => {
  const thin = fitTitle({ textWidthAtBase: 100, boxW: 338, boxH: 15 })
  assert.ok(thin.fontPx <= 15 / 1.2 + 0.01 && thin.fontPx >= 9)
  assert.deepEqual(fitTitle({ textWidthAtBase: 5000, boxW: 338, boxH: 15 }), { fontPx: 9, lines: 1, ellipsis: true })
})

test('chooseInk: light ink on dark boxes, dark ink on light boxes', () => {
  assert.equal(chooseInk(BOX_COLOURS['red-velvet']!), '#f4f4f4')
  assert.equal(chooseInk(BOX_COLOURS['low-fry-cassette']!), '#1c1c1c')
  assert.equal(titleInkFor('sound-machine'), titleInkFor('sound-machine'))
})

test('TITLE_BOXES: every custom design once, inside the cassette', () => {
  assert.deepEqual(Object.keys(TITLE_BOXES).sort(), [...CUSTOM_DESIGNS].sort())
  for (const [id, b] of Object.entries(TITLE_BOXES)) {
    assert.ok(b.x >= CASSETTE.x && b.y >= CASSETTE.y && b.x + b.w <= CASSETTE.x + CASSETTE.w && b.y + b.h <= CASSETTE.y + CASSETTE.h, id)
  }
})

test('fitTitle: a medium-height box still wraps at the smallest two-line size', () => {
  const r = fitTitle({ textWidthAtBase: 560, boxW: 200, boxH: 45 })
  assert.equal(r.lines, 2)
  assert.ok(r.fontPx >= 12 && 2 * r.fontPx * 1.2 <= 45)
})
