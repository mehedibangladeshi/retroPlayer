import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launchGate } from '../src/main/launchGate.ts'
import { DEFAULT_DOCKS, inferDocks, layout, type Rect } from '../src/main/dock.ts'

test('launchGate: active until every window it waits for has been shown', () => {
  const g = launchGate(['power', 'album'], () => 0)
  assert.equal(g.active(), true)
  assert.equal(g.shown('album'), false)
  assert.equal(g.active(), true)
  assert.equal(g.shown('album'), false) // twice is the same
  assert.equal(g.shown('power'), true) // the last one ends it
  assert.equal(g.active(), false)
})

test('launchGate: a window that never shows cannot hold the gate past its deadline', () => {
  let t = 0
  const g = launchGate(['power'], () => t, 1000)
  t = 999
  assert.equal(g.active(), true)
  t = 1000
  assert.equal(g.active(), false)
})

test('launchGate: nothing to wait for is never active', () => {
  assert.equal(launchGate([], () => 0).active(), false)
})

// Why the gate exists: docks read back from the geometry of a half-shown group give the album the wrong anchor for good.
test('the album, still at its start spot beside the playlist while the power deck is not shown, is read back docked to the player', () => {
  const r = (x: number, y: number, width: number): Rect => ({ x, y, width, height: 100 })
  const start = { player: r(100, 100, 200), playlist: r(302, 100, 100), album: r(302, 100, 90) }
  const inferred = inferDocks(layout(start, DEFAULT_DOCKS), ['player', 'album', 'playlist'])
  assert.equal(inferred.album?.to, 'player') // designed: to the power deck, above it; here it would stack on the playlist
})
