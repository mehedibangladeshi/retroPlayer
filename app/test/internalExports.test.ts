import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import * as position from '../src/renderer/src/engine/smoothPosition.ts'
import * as dock from '../src/main/dock.ts'
import * as lock from '../src/main/lock.ts'
import * as power from '../src/renderer/src/views/powerMath.ts'

test('implementation-only constants and docking helpers are private', () => {
  for (const [module, name] of [[position, 'HOLD_CLOSE_MS'], [dock, 'SNAP_PX'], [lock, 'visibleDocks'], [power, 'KNOB_SWEEP'], [power, 'VOLUME_STEP']] as const) {
    assert.equal(Object.hasOwn(module, name), false, name)
  }
})

test('the unused stretch-fit hook is removed', () => {
  assert.equal(existsSync(new URL('../src/renderer/src/views/useStretchFit.ts', import.meta.url)), false)
})
