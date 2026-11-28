import { test } from 'node:test'
import assert from 'node:assert/strict'
import { waitStable } from '../../scripts/e2e/settle.mjs'

test('waitStable returns an already stable value after the stable period', async () => {
  let t = 0
  let reads = 0
  const value = await waitStable(async () => {
    reads++
    return { x: 1 }
  }, {
    stableMs: 300,
    intervalMs: 100,
    sleep: async (ms) => { t += ms },
    now: () => t
  })

  assert.deepEqual(value, { x: 1 })
  assert.equal(t, 300)
  assert.equal(reads, 4)
})

test('waitStable restarts the stable period after each change', async () => {
  let t = 0
  let reads = 0
  const values = ['first', 'second', 'final']
  const value = await waitStable(async () => values[Math.min(reads++, 2)], {
    stableMs: 300,
    intervalMs: 100,
    sleep: async (ms) => { t += ms },
    now: () => t
  })

  assert.equal(value, 'final')
  assert.equal(t, 500)
  assert.equal(reads, 6)
})

test('waitStable returns the last read when the deadline passes', async () => {
  let t = 0
  let reads = 0
  const value = await waitStable(async () => ++reads, {
    stableMs: 300,
    deadlineMs: 350,
    intervalMs: 100,
    sleep: async (ms) => { t += ms },
    now: () => t
  })

  assert.equal(value, 5)
  assert.equal(t, 400)
  assert.equal(reads, 5)
})

test('waitStable uses the supplied equality function', async () => {
  let t = 0
  let reads = 0
  const value = await waitStable(async () => ({ id: 1, revision: ++reads }), {
    stableMs: 200,
    intervalMs: 100,
    sleep: async (ms) => { t += ms },
    now: () => t,
    equal: (a, b) => a.id === b.id
  })

  assert.deepEqual(value, { id: 1, revision: 3 })
  assert.equal(t, 200)
  assert.equal(reads, 3)
})

test('geometry readiness waits past a stable intermediate resize before asserting the exact hinge', async () => {
  let t = 0
  const value = await waitStable(async () => ({ albumRight: 717, flapX: t < 600 ? 716 : 717 }), {
    stableMs: 200,
    intervalMs: 100,
    sleep: async (ms) => { t += ms },
    now: () => t,
    ready: (bounds) => bounds.flapX === bounds.albumRight
  })
  assert.deepEqual(value, { albumRight: 717, flapX: 717 })
  assert.equal(t, 800)
})

test('a persistent one-pixel hinge mismatch fails rather than accepting stable wrong bounds', async () => {
  let t = 0
  await assert.rejects(waitStable(async () => ({ albumRight: 717, flapX: 716 }), {
    deadlineMs: 500,
    intervalMs: 100,
    sleep: async (ms) => { t += ms },
    now: () => t,
    ready: (bounds) => bounds.flapX === bounds.albumRight
  }), /did not settle/)
})
