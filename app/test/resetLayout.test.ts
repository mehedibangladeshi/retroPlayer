import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_DOCKS, GAP, dockWithout, inferDocks, layout, resetRects } from '../src/main/dock.ts'

// Window sizes at one height (the rack's width is ignored: Reset computes it).
const sizes = { player: { width: 480, height: 386 }, playlist: { width: 386, height: 386 }, power: { width: 183, height: 386 }, album: { width: 371, height: 386 }, rack: { width: 100, height: 386 } }
const o = { x: 500, y: 400 } // the player's top-left

test('resetRects: bottom row power | player | playlist, top row album above power and rack to its right', () => {
  const r = resetRects(sizes, o)
  assert.deepEqual(r.player, { ...o, ...sizes.player })
  assert.equal(r.power.x + r.power.width + GAP, r.player.x)
  assert.equal(r.playlist.x, r.player.x + r.player.width + GAP)
  assert.ok([r.power, r.playlist].every((w) => w.y === r.player.y))
  // album directly above power, left edges aligned; rack top-aligned with album, right of it
  assert.equal(r.album.x, r.power.x)
  assert.equal(r.album.y + r.album.height + GAP, r.power.y)
  assert.equal(r.rack.x, r.album.x + r.album.width + GAP)
  assert.equal(r.rack.y, r.album.y)
  // rack's right edge = playlist's right edge; equal row heights
  assert.equal(r.rack.x + r.rack.width, r.playlist.x + r.playlist.width)
  assert.equal(r.rack.height, r.player.height)
})

test('docks inferred from the laid-out rects (as after a restart) lay out the same windows', () => {
  const r = resetRects(sizes, o)
  const stub = Object.fromEntries(Object.keys(r).map((k) => [k, { ...r[k], x: 0, y: 0 }]))
  assert.deepEqual(layout({ ...stub, player: r.player }, inferDocks(r, ['player'])), r)
})

test('power closed: album and rack are re-anchored and still follow the player', () => {
  const r = resetRects(sizes, o)
  const rest = { ...r }
  delete rest.power
  const docks = dockWithout(r, DEFAULT_DOCKS, 'power')
  assert.deepEqual(docks.power, DEFAULT_DOCKS.power) // the closed window keeps its dock for when it reopens
  const moved = { ...rest, player: { ...rest.player, x: rest.player.x + 70, y: rest.player.y + 30 } }
  const out = layout(moved, docks)
  for (const k of ['album', 'rack', 'playlist']) assert.deepEqual(out[k], { ...rest[k], x: rest[k].x + 70, y: rest[k].y + 30 }, k)
})
