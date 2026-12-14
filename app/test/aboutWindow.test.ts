import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INFO_SIZES, infoBounds } from '../src/shared/about.ts'

test('infoBounds: centred over the player at the window kind size', () => {
  const b = infoBounds('about', { x: 100, y: 100, width: 800, height: 600 }, { x: 0, y: 0, width: 1920, height: 1080 })
  assert.deepEqual(b, { x: 100 + (800 - INFO_SIZES.about.width) / 2, y: 100 + (600 - INFO_SIZES.about.height) / 2, ...INFO_SIZES.about })
})

test('infoBounds: kept on the work area', () => {
  const area = { x: 0, y: 0, width: 1000, height: 700 }
  const b = infoBounds('donate', { x: -500, y: 650, width: 300, height: 300 }, area)
  assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 1000 && b.y + b.height <= 700)
})

test('infoBounds: a window taller than the work area is clamped to it', () => {
  const b = infoBounds('donate', { x: 0, y: 0, width: 800, height: 500 }, { x: 0, y: 0, width: 1000, height: 500 })
  assert.deepEqual([b.y, b.height], [0, 500])
})
