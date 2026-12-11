import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mountedIndices, scrollLeftForIndex, visibleRange } from '../src/renderer/src/views/rackWindow.ts'

const shelf = { scrollLeft: 0, viewportWidth: 350, itemWidth: 100, gap: 12, padding: 24, count: 200, overscan: 2 }

test('visibleRange: start of list includes overscan', () => {
  assert.deepEqual(visibleRange(shelf), { start: 0, end: 5 })
})

test('visibleRange: middle includes partially visible spines and overscan', () => {
  assert.deepEqual(visibleRange({ ...shelf, scrollLeft: 1150 }), { start: 8, end: 16 })
})

test('visibleRange: end of list clamps to count', () => {
  assert.deepEqual(visibleRange({ ...shelf, scrollLeft: 22086 }), { start: 194, end: 200 })
})

test('visibleRange: count smaller than viewport renders the whole list', () => {
  assert.deepEqual(visibleRange({ ...shelf, count: 2 }), { start: 0, end: 2 })
})

test('visibleRange: empty list has an empty range', () => {
  assert.deepEqual(visibleRange({ ...shelf, count: 0 }), { start: 0, end: 0 })
})

test('visibleRange: overscan and outlying scroll positions stay clamped', () => {
  assert.deepEqual(visibleRange({ ...shelf, overscan: 500 }), { start: 0, end: 200 })
  assert.deepEqual(visibleRange({ ...shelf, scrollLeft: -100 }), { start: 0, end: 5 })
  assert.deepEqual(visibleRange({ ...shelf, scrollLeft: 100000 }), { start: 200, end: 200 })
})

test('visibleRange: 200 and 5000 spines need only a small viewport window', () => {
  for (const count of [200, 5000]) {
    const range = visibleRange({ ...shelf, count, scrollLeft: 1150 })
    assert.deepEqual(range, { start: 8, end: 16 })
    assert.ok(range.end - range.start <= 8)
  }
})

test('mountedIndices: pins inside the visible range mount only once', () => {
  assert.deepEqual(mountedIndices({ start: 2, end: 5 }, [3], 10), [2, 3, 4])
})

test('mountedIndices: pins outside the visible range stay mounted', () => {
  assert.deepEqual(mountedIndices({ start: 2, end: 5 }, [0, 8], 10), [0, 2, 3, 4, 8])
})

test('mountedIndices: duplicate pins mount only once', () => {
  assert.deepEqual(mountedIndices({ start: 2, end: 4 }, [7, 7, 2, 2], 10), [2, 3, 7])
})

test('mountedIndices: negative and out-of-range pins are dropped', () => {
  assert.deepEqual(mountedIndices({ start: 0, end: 2 }, [-1, -5, 5, 20], 5), [0, 1])
  assert.deepEqual(mountedIndices({ start: 0, end: 0 }, [-1, 0], 0), [])
})

test('mountedIndices: indices are sorted numerically ascending and range clamps to count', () => {
  assert.deepEqual(mountedIndices({ start: 8, end: 15 }, [12, 2, 6, 0], 13), [0, 2, 6, 8, 9, 10, 11, 12])
})

test('scrollLeftForIndex puts a far spine inside the visible range', () => {
  const left = scrollLeftForIndex(150, shelf)
  const r = visibleRange({ ...shelf, scrollLeft: left })
  assert.ok(r.start <= 150 && 150 < r.end)
  assert.equal(scrollLeftForIndex(0, shelf), 0)
})
