import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SOUND, engineSoundVolume, parseSoundSettings } from '../src/shared/soundSettings.ts'

test('parseSoundSettings: valid input passes through', () => {
  assert.deepEqual(parseSoundSettings({ enabled: false, volume: 0.4 }), { enabled: false, volume: 0.4 })
})

test('parseSoundSettings: volume is clamped to 0..1', () => {
  assert.equal(parseSoundSettings({ enabled: true, volume: 3 })?.volume, 1)
  assert.equal(parseSoundSettings({ enabled: true, volume: -2 })?.volume, 0)
})

test('parseSoundSettings: invalid input is rejected', () => {
  for (const v of [undefined, null, 1, 'x', [], {}, { enabled: 'yes', volume: 1 }, { enabled: true, volume: '1' }, { enabled: true, volume: NaN }, { enabled: true, volume: Infinity }, { enabled: true }]) {
    assert.equal(parseSoundSettings(v), undefined, JSON.stringify(v))
  }
})

test('DEFAULT_SOUND is on at full volume', () => {
  assert.deepEqual(DEFAULT_SOUND, { enabled: true, volume: 1 })
})

test('engineSoundVolume: 0 when disabled, else the volume', () => {
  assert.equal(engineSoundVolume({ enabled: false, volume: 0.7 }), 0)
  assert.equal(engineSoundVolume({ enabled: true, volume: 0.7 }), 0.7)
})
