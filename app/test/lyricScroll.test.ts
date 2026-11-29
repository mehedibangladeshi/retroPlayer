import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lyricScroll } from '../src/renderer/src/views/lyricScroll.ts'

test('one resize subscription follows the latest cue and following state until disposal', () => {
  let subscriptions = 0, disconnected = false
  let resize!: () => void
  const centred: number[] = []
  const scroll = lyricScroll(cue => centred.push(cue), callback => {
    subscriptions++
    resize = callback
    return () => { disconnected = true }
  })
  scroll.update(1, true)
  scroll.update(2, true)
  resize()
  assert.deepEqual(centred, [1, 2, 2])
  scroll.update(3, false)
  resize()
  assert.deepEqual(centred, [1, 2, 2])
  scroll.update(3, true)
  resize()
  assert.deepEqual(centred, [1, 2, 2, 3, 3])
  assert.equal(subscriptions, 1)
  scroll.dispose()
  assert.equal(disconnected, true)
})
