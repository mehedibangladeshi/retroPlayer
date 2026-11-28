import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pageSlots } from '../src/renderer/src/views/designPager.ts'
import { PAGE_SIZE } from '../src/renderer/src/views/cassetteDesign.ts'

test('a design page has four ordered slots', () => {
  assert.deepEqual(pageSlots(['a', 'b', 'c', 'd', 'e'], 0, PAGE_SIZE), ['a', 'b', 'c', 'd'])
})

test('a short final page keeps empty slots to preserve tile width', () => {
  assert.deepEqual(pageSlots(['a', 'b', 'c', 'd', 'e', 'f'], 4, PAGE_SIZE), ['e', 'f', null, null])
})

test('an empty design list has four empty slots', () => {
  assert.deepEqual(pageSlots([], 0, PAGE_SIZE), [null, null, null, null])
})
