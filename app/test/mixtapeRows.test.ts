import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keyboardMoveIndex, missingRecheckInterval } from '../src/renderer/src/views/trackRowName.ts'

test('keyboard reorder moves one place and stops at either boundary', () => {
  assert.equal(keyboardMoveIndex('ArrowUp', 2, 4), 1)
  assert.equal(keyboardMoveIndex('ArrowDown', 2, 4), 3)
  assert.equal(keyboardMoveIndex('ArrowUp', 0, 4), null)
  assert.equal(keyboardMoveIndex('ArrowDown', 3, 4), null)
  assert.equal(keyboardMoveIndex('ArrowDown', 0, 1), null)
  assert.equal(keyboardMoveIndex('ArrowDown', -1, 4), null)
  assert.equal(keyboardMoveIndex('ArrowUp', 4, 4), null)
  assert.equal(keyboardMoveIndex('ArrowDown', 0, 0), null)
  assert.equal(keyboardMoveIndex('Enter', 1, 4), null)
})

test('missing-file polling runs every five seconds only for a visible Mixtape', () => {
  assert.equal(missingRecheckInterval(true, 'visible'), 5000)
  assert.equal(missingRecheckInterval(true, 'hidden'), null)
  assert.equal(missingRecheckInterval(false, 'visible'), null)
  assert.equal(missingRecheckInterval(false, 'hidden'), null)
})
