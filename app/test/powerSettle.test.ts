import { test } from 'node:test'
import assert from 'node:assert/strict'
import { settled } from '../src/renderer/src/views/power/smoothing.ts'

test('settled is true when every shown value is within eps of its target', () => {
  assert.equal(settled([0.5, 0.2], [0.5, 0.2]), true)
  assert.equal(settled([0.5004], [0.5]), true)
})

test('settled is false while any value is still moving', () => {
  assert.equal(settled([0.5, 0.3], [0.5, 0.2]), false)
})

test('settled pads a short side with zeros (empty target means decay to zero)', () => {
  assert.equal(settled([0.4], []), false)
  assert.equal(settled([], [0, 0]), true)
  assert.equal(settled([0, 0.0001], []), true)
})
