import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FLAP_TEXT_DEFAULT, FLAP_TEXT_SIZES, flapTextSizes, parseFlapTextSize, stepFlapTextSize } from '../src/shared/flapTextSize.ts'

test('default step is one larger than the old View page (p 24, h3 50)', () => {
  assert.equal(FLAP_TEXT_SIZES[0], 24)
  assert.equal(FLAP_TEXT_DEFAULT, 1)
  const s = flapTextSizes(FLAP_TEXT_DEFAULT)
  assert.equal(s.body, 28)
  assert.equal(s.title, 58)
})

test('sizes grow with the step, and Edit and View read the same values', () => {
  for (let i = 1; i < FLAP_TEXT_SIZES.length; i++) {
    const a = flapTextSizes(i - 1), b = flapTextSizes(i)
    assert.ok(b.body > a.body && b.title > a.title && b.buttonHeight > a.buttonHeight && b.button > a.button)
  }
  assert.deepEqual(flapTextSizes(2), flapTextSizes(2))
})

test('parse clamps and falls back to the default', () => {
  const max = FLAP_TEXT_SIZES.length - 1
  for (const v of [undefined, '2', 1.5, NaN, null]) assert.equal(parseFlapTextSize(v), FLAP_TEXT_DEFAULT)
  assert.equal(parseFlapTextSize(-3), 0)
  assert.equal(parseFlapTextSize(99), max)
  assert.equal(stepFlapTextSize(max, 1), max)
  assert.equal(stepFlapTextSize(0, -1), 0)
  assert.equal(stepFlapTextSize(1, 1), 2)
})
