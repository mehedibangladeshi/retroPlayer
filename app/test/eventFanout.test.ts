import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wantsEvent } from '../src/main/eventFanout.ts'

const shown = { visible: true, minimized: false }
const hidden = { visible: false, minimized: false }
const minimized = { visible: true, minimized: true }

test('wantsEvent: position and levels are skipped for a hidden window', () => {
  assert.equal(wantsEvent('position', hidden), false)
  assert.equal(wantsEvent('levels', hidden), false)
})

test('wantsEvent: position and levels are skipped for a minimized window', () => {
  assert.equal(wantsEvent('levels', minimized), false)
  assert.equal(wantsEvent('position', minimized), false)
})

test('wantsEvent: position and levels still reach a visible window', () => {
  assert.equal(wantsEvent('position', shown), true)
  assert.equal(wantsEvent('levels', shown), true)
})

test('wantsEvent: other events always reach hidden and minimized windows', () => {
  assert.equal(wantsEvent('state', hidden), true)
  assert.equal(wantsEvent('ended', hidden), true)
  assert.equal(wantsEvent('error', minimized), true)
})
