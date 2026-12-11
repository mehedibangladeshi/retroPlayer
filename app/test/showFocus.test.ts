import { test } from 'node:test'
import assert from 'node:assert/strict'
import { oneShot, showsWithFocus } from '../src/main/showFocus.ts'

test('showsWithFocus: only the J-Flap, opened by the user, takes focus and the top', () => {
  assert.equal(showsWithFocus('jflap', false), true)
  assert.equal(showsWithFocus('jflap', true), false) // Linux restore path stays inactive
  for (const hash of ['playlist', 'album', 'rack', 'power']) assert.equal(showsWithFocus(hash, false), false)
})

test('oneShot: take reads and clears, so a missed consumer cannot leak into a later show', () => {
  const f = oneShot()
  assert.equal(f.take(), false)
  f.set()
  assert.equal(f.take(), true)
  assert.equal(f.take(), false)
})
