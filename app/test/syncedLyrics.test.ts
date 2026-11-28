import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseLrc } from '../src/shared/syncedLyrics.ts'

test('LRC fractions, repeats, global offsets and stable duplicate joins', () => {
  assert.deepEqual(parseLrc('[00:03]third\n[00:01.2][00:02.345]first\n[00:01.20]first\n[00:01.200]second\n[offset:+500]\n[offset:-200]'), [
    { positionMs: 1000, text: 'first\nsecond' }, { positionMs: 2145, text: 'first' }, { positionMs: 2800, text: 'third' }
  ])
  assert.deepEqual(parseLrc('[00:01]delayed\n[offset:200]'), [{ positionMs: 1200, text: 'delayed' }])
})

test('engine positions select current and past cues without advancing during pause; reset and backwards seek recompute', async () => {
  const { currentLyric, lyricsFollow } = await import('../src/shared/syncedLyrics.ts')
  const cues = [{ positionMs: 1000, text: 'one' }, { positionMs: 2000, text: '' }, { positionMs: 3000, text: 'three' }]
  assert.equal(currentLyric(cues, 999), -1)
  assert.equal(currentLyric(cues, 1000), 0)
  assert.equal(currentLyric(cues, 1500), 0) // paused engine position remains authoritative
  assert.equal(currentLyric(cues, 2000), 1) // blank clears active text, earlier indices are past
  assert.equal(currentLyric(cues, 3500), 2)
  assert.equal(currentLyric(cues, 1200), 0)
  assert.equal(currentLyric([], 3500), -1)
  assert.equal(currentLyric(cues, 0), -1)
  assert.equal(lyricsFollow(true, 'programmatic'), true)
  assert.equal(lyricsFollow(true, 'manual'), false)
  assert.equal(lyricsFollow(false, 'programmatic'), false)
  assert.equal(lyricsFollow(false, 'follow'), true)
  assert.equal(lyricsFollow(false, 'seek'), true)
  assert.equal(lyricsFollow(false, 'reset'), true)
})

test('malformed markers discard whole lines; blank cues, clamping, limits and literal word markers follow the spike', () => {
  const input = '[ar:Metadata]\nprose\n[00:01][00:99]bad\n[00:02.1234]bad\n[00:02:12]bad\n[-1:02]bad\n[00:01]start\n[00:02]\n[00:03]<00:01.20>literal\n[1440:01]unreachable\n[offset:-2000]\n[offset:600001]'
  assert.deepEqual(parseLrc(input), [{ positionMs: 0, text: 'start' }, { positionMs: 1000, text: '<00:01.20>literal' }, { positionMs: 86399000, text: 'unreachable' }])
  assert.deepEqual(parseLrc('[00:01]start\n[00:02] \n[1440:01]too late'), [{ positionMs: 1000, text: 'start' }, { positionMs: 2000, text: '' }])
  for (const input of ['[00:01]', '[00:61]bad', '[00:01]'.repeat(17) + 'bad', 'x'.repeat(65537), '[00:01]'+ 'x'.repeat(4097), '\n'.repeat(2048)]) assert.equal(parseLrc(input), null)
})
