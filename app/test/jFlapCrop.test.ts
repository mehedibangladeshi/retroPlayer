import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampCrop, zoomCrop, panCrop, cropPixels } from '../src/shared/jFlapCrop.ts'

test('arbitrary aspect ratios cover the square, clamp edges and limit zoom to 1–4', () => {
  for (const size of [{ width: 900, height: 600 }, { width: 600, height: 900 }, { width: 137, height: 53 }]) {
    const fit = clampCrop(size)
    assert.equal(fit.width, Math.min(size.width, size.height))
    const edge = clampCrop(size, { x: -100, y: 9000, width: 1, height: 1 })
    assert.equal(edge.x, 0)
    assert.equal(edge.y + edge.height, size.height)
    assert.equal(edge.width, Math.min(size.width, size.height) / 4)
    assert.deepEqual(zoomCrop(size, fit, 0), fit)
    assert.equal(zoomCrop(size, fit, 10).width, fit.width / 4)
  }
})

test('zoom preserves the crop centre until an edge is reached; design-pixel pan and saved pixels agree', () => {
  const size = { width: 900, height: 600 }
  const zoomed = zoomCrop(size, clampCrop(size), 2)
  assert.deepEqual(zoomed, { x: 300, y: 150, width: 300, height: 300 })
  assert.deepEqual(panCrop(size, zoomed, 220, -220), { x: 150, y: 300, width: 300, height: 300 })
  assert.deepEqual(zoomCrop(size, zoomed, 1), clampCrop(size))
  assert.deepEqual(cropPixels(size, { x: 599.8, y: 299.8, width: 300.2, height: 300.2 }), { x: 600, y: 300, width: 300, height: 300 })
})
test('non-finite crop, size, zoom and pointer inputs are rejected', () => {
  const size = { width: 900, height: 600 }, crop = clampCrop(size)
  for (const value of [NaN, Infinity, -Infinity]) {
    for (const key of ['x', 'y', 'width', 'height']) assert.throws(() => clampCrop(size, { ...crop, [key]: value }), /Invalid/)
    assert.throws(() => clampCrop({ width: value, height: 600 }), /Invalid/)
    assert.throws(() => zoomCrop(size, crop, value), /Invalid/)
    assert.throws(() => panCrop(size, crop, value, 0), /Invalid/)
  }
})
