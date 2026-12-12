import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flapVisiblePages, flapSpreadWidth } from '../src/shared/jFlap.ts'

test('only filled pages occupy space until the reversible add page is revealed', () => {
  assert.equal(flapVisiblePages(false, 3, true), 0)
  assert.equal(flapVisiblePages(true, 0, false), 1)
  assert.equal(flapVisiblePages(true, 1, false), 1)
  assert.equal(flapVisiblePages(true, 1, true), 2)
  assert.equal(flapVisiblePages(true, 2, false), 2)
  assert.equal(flapVisiblePages(true, 2, true), 3)
  assert.equal(flapVisiblePages(true, 3, true), 3)
  assert.equal(flapSpreadWidth(794, 1), 794)
  assert.equal(flapSpreadWidth(794, 2), 1586)
  assert.equal(flapSpreadWidth(794, 3), 2378)
})

test('hinges open with .3s stagger, close in reverse, and reveal only the extra page', async () => {
  const { flapHinges } = await import('../src/shared/jFlap.ts')
  assert.deepEqual(flapHinges(0, 3), [
    { angle: 0, delay: 0, inert: false }, { angle: 0, delay: 300, inert: false }, { angle: 0, delay: 600, inert: false }
  ])
  assert.deepEqual(flapHinges(3, 0), [
    { angle: 90, delay: 600, inert: true }, { angle: -172, delay: 300, inert: true }, { angle: 172, delay: 0, inert: true }
  ])
  assert.equal(flapHinges(2, 3)[2].delay, 0)
  assert.deepEqual(flapHinges(3, 0, true).map(h => h.delay), [0, 0, 0])
})

test('width easing lasts 600ms and a reversed resize starts at the current width', async () => {
  const { flapWidthAt } = await import('../src/shared/jFlap.ts')
  assert.equal(flapWidthAt(794, 1586, 0), 794)
  assert.equal(flapWidthAt(794, 1586, 600), 1586)
  const interrupted = flapWidthAt(794, 1586, 200)
  assert.ok(interrupted > 794 && interrupted < 1586)
  assert.equal(flapWidthAt(interrupted, 794, 0), interrupted)
  assert.equal(flapWidthAt(interrupted, 794, 600), 794)
  assert.equal(flapWidthAt(794, 1586, 0, true), 1586)
})

test('the accent frame shows only once the window is as wide as the open pages', async () => {
  const { flapFrameShown, flapSpreadWidth } = await import('../src/shared/jFlap.ts')
  const full = flapSpreadWidth(400, 3) + 6
  assert.equal(flapFrameShown(true, full, 400, 3, 3), true)
  assert.equal(flapFrameShown(true, full - 1, 400, 3, 3), false) // window still growing or shrinking
  assert.equal(flapFrameShown(true, 1, 400, 3, 3), false)
  assert.equal(flapFrameShown(false, full, 400, 0, 3), false) // folding: no frame even while still wide
})

test('wheel input maps vertical movement to horizontal scrolling', async () => {
  const { flapWheelDelta, flapTextCanScroll } = await import('../src/shared/jFlap.ts')
  assert.equal(flapWheelDelta(0, 100, 0, 50, 300), 100)
  assert.equal(flapWheelDelta(0, 3, 1, 50, 300), 48) // lines
  assert.equal(flapWheelDelta(100, 20, 0, 50, 300), null) // native horizontal gesture
  assert.equal(flapWheelDelta(0, -100, 0, 0, 300), null) // already at the left end
  assert.equal(flapWheelDelta(0, 100, 0, 300, 300), null) // already at the right end
  assert.equal(flapTextCanScroll(0, 100, 400, -50), false)
  assert.equal(flapTextCanScroll(10, 100, 400, -50), true)
  assert.equal(flapTextCanScroll(0, 100, 400, 50), true)
  assert.equal(flapTextCanScroll(300, 100, 400, 50), false)
})

test('the strip (sideways scrolling) exists only above three pages, and reduced motion scrolls instantly', async () => {
  const { flapStrip, flapScrollBehavior } = await import('../src/shared/jFlap.ts')
  assert.deepEqual([1, 2, 3, 4, 5].map(flapStrip), [false, false, false, true, true])
  assert.equal(flapScrollBehavior(true), 'auto')
  assert.equal(flapScrollBehavior(false), 'smooth')
})
