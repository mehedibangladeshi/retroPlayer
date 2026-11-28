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
