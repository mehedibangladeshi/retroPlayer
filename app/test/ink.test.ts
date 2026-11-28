import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hexRgb, inkFor, luminance } from '../src/shared/ink.ts'

test('luminance: linearizes sRGB channels with WCAG weights', () => {
  assert.equal(luminance([0, 0, 0]), 0)
  assert.equal(luminance([255, 255, 255]), 1)
  assert.equal(luminance([255, 0, 0]), 0.2126)
  assert.ok(Math.abs(luminance([119, 119, 119]) - 0.184474994500441) < 1e-12)
  assert.ok(Math.abs(luminance([10, 10, 10]) - 10 / 255 / 12.92) < 1e-12)
})

test('inkFor: white on dark, black on light, picks the higher contrast on mid', () => {
  for (const rgb of [[0, 0, 0], [0, 0, 128]] satisfies [number, number, number][]) {
    assert.equal(inkFor(rgb), '#ffffff')
  }
  for (const rgb of [[255, 255, 255], [255, 255, 0], [119, 119, 119], [118, 118, 118]] satisfies [number, number, number][]) {
    assert.equal(inkFor(rgb), '#000000')
  }
})

test('hexRgb: parses six-digit hex colours', () => {
  assert.deepEqual(hexRgb('#0a14ff'), [10, 20, 255])
  assert.deepEqual(hexRgb('#ABCDEF'), [171, 205, 239])
})
