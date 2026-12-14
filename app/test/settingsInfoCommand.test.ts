import { test } from 'node:test'
import assert from 'node:assert/strict'
import { infoCommand } from '../src/main/infoCommand.ts'
import { SOUNDS } from '../src/shared/sounds.ts'

test('info dialogs may play any registered sound', () => {
  for (const name of Object.keys(SOUNDS)) {
    assert.deepEqual(infoCommand({ v: 1, type: 'playSound', name }), { v: 1, type: 'playSound', name })
  }
})

test('info dialogs reject other commands and invalid playSound requests', () => {
  for (const command of [
    null,
    { v: 1, type: 'play' },
    { v: 1, type: 'unload' },
    { v: 1, type: 'stopSound', name: 'click' },
    { v: 1, type: 'loadSound', name: 'click', path: '/audio.wav' },
    { v: 1, type: 'setSoundVolume', volume: 1 },
    { v: 2, type: 'playSound', name: 'click' },
    { v: 1, type: 'playSound' },
    { v: 1, type: 'playSound', name: 'toString' },
    { v: 1, type: 'playSound', name: 'click', loop: 'true' }
  ]) {
    assert.equal(infoCommand(command), null, JSON.stringify(command))
  }
})

test('the sanitised command carries only validated fields', () => {
  const big = 10n // not JSON-serialisable
  assert.deepEqual(infoCommand({ v: 1, type: 'playSound', name: 'click', loop: true, extra: big }), { v: 1, type: 'playSound', name: 'click', loop: true })
  assert.deepEqual(infoCommand({ v: 1, type: 'playSound', name: 'click', extra: big }), { v: 1, type: 'playSound', name: 'click' })
})
