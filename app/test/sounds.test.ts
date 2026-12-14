import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { SOUNDS } from '../src/shared/sounds.ts'
import { hoverGate } from '../src/renderer/src/views/soundThrottle.ts'

test('every sound has a file in assets/audio, and the new names exist', () => {
  for (const f of Object.values(SOUNDS)) assert.ok(existsSync(new URL(`../../assets/audio/${f}`, import.meta.url)), f)
  for (const n of ['spineHover', 'spineDouble', 'flapTab', 'lyricTab', 'boxTab']) assert.ok(n in SOUNDS, n)
  assert.equal(SOUNDS.stop, 'stop_sound.mp3')
})

test('hoverGate: at most one per interval, never while a drag or press is on', () => {
  const g = hoverGate(120)
  assert.equal(g(1000, false), true)
  assert.equal(g(1050, false), false)
  assert.equal(g(1120, true), false) // blocked by drag/press, and does not consume the slot
  assert.equal(g(1120, false), true)
})
