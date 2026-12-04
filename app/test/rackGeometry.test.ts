import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCROLLBAR_H, SHELF_MARGIN, spineHeight } from '../src/shared/rackGeometry.ts'

// Hover lift is at most 12 px (RackView.css) and must stay inside the top padding.
const LIFT = 12

for (const shelfH of [400, 845.5, 1200]) {
  test(`spine fits the shelf's inner box at shelf height ${shelfH}`, () => {
    assert.ok(LIFT <= SHELF_MARGIN, 'lift stays in the top padding')
    assert.ok(2 * SHELF_MARGIN + spineHeight(shelfH) + SCROLLBAR_H <= shelfH, 'pads + spine + scrollbar <= shelf')
  })
}
