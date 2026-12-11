import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canRevealFlap, editPlayingAlbum, parseFlapMove, resetPlayer } from '../src/main/waveTwo.ts'

test('only an authorized loaded album on the rack opens its editor', () => {
  for (const authorized of [true, false]) for (const loaded of [true, false]) for (const dir of [null, '/album', '/missing']) {
    const calls: string[] = []
    const expected = authorized && loaded && dir === '/album'
    assert.equal(editPlayingAlbum(authorized, loaded, dir, [{ dir: '/album' }], d => { calls.push(d) }), expected)
    assert.deepEqual(calls, expected ? ['/album'] : [])
  }
})

test('page moves validate sender, target, revision, integer index and direction', () => {
  const state = { dir: '/album', revision: 4, open: true, eligible: true }
  const request = { dir: '/album', revision: 4, index: 2, delta: -1 }
  assert.deepEqual(parseFlapMove(request, state, true), request)
  for (const value of [null, [], {}, { ...request, dir: 3 }, { ...request, dir: '/other' }, { ...request, revision: '4' }, { ...request, revision: 3 }, { ...request, index: '2' }, { ...request, index: 0.5 }, { ...request, index: -1 }, { ...request, index: 5 }, { ...request, delta: 0 }]) {
    assert.throws(() => parseFlapMove(value, state, true))
  }
  assert.throws(() => parseFlapMove(request, state, false))
  assert.throws(() => parseFlapMove(request, { ...state, open: false }, true))
  assert.throws(() => parseFlapMove(request, { ...state, eligible: false }, true))
})

test('reveal allows a fourth and fifth page while respecting the five-page limit', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(canRevealFlap), [false, true, true, true, true, false])
})

test('reset player unloads the engine and forgets the saved session', () => {
  const calls: string[] = []
  resetPlayer(cmd => calls.push(cmd.type), () => calls.push('forget'))
  assert.deepEqual(calls, ['unload', 'forget'])
})
