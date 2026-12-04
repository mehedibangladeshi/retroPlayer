import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Album, AlbumTrack } from '../src/shared/protocol.ts'
import { scanWaiter } from '../src/main/rackTracks.ts'

const album = (dir: string): Album => ({ dir, title: 'T', artist: null, year: null, cover: null, tracks: [] })

test('request sends the path and resolves on the matching answer', async () => {
  const sent: string[] = []
  const w = scanWaiter((p) => sent.push(p), 1000)
  const p = w.request('/a')
  assert.deepEqual(sent, ['/a'])
  assert.equal(w.answer('/b', album('/b')), false)
  assert.equal(w.answer('/a', album('/a')), true)
  assert.deepEqual(await p, album('/a'))
  assert.equal(w.answer('/a', album('/a')), false)
})

test('duplicate requests share one send and all resolve', async () => {
  const sent: string[] = []
  const w = scanWaiter((p) => sent.push(p), 1000)
  const a = w.request('/a')
  const b = w.request('/a')
  assert.deepEqual(sent, ['/a'])
  assert.equal(w.answer('/a', null), true)
  assert.deepEqual(await Promise.all([a, b]), [null, null])
})

test('a request with no answer resolves null after the timeout, and the late answer is still consumed', async () => {
  const w = scanWaiter(() => {}, 5)
  assert.equal(await w.request('/a'), null)
  assert.equal(w.answer('/a', album('/a')), true)
  assert.equal(w.answer('/a', album('/a')), false)
})

test('a request after a timeout sends a fresh scan and both answers are consumed', async () => {
  const sent: string[] = []
  const w = scanWaiter((p) => sent.push(p), 5)
  assert.equal(await w.request('/a'), null)
  const p = w.request('/a')
  assert.deepEqual(sent, ['/a', '/a'])
  assert.equal(w.answer('/a', album('/a')), true)
  assert.deepEqual(await p, album('/a'))
  assert.equal(w.answer('/a', album('/a')), true)
  assert.equal(w.answer('/a', album('/a')), false)
})

test('a preview then a rack-add of the same path: the first answer is the preview, the second is recorded', async () => {
  const w = scanWaiter(() => {}, 1000)
  const p = w.request('/a')
  assert.equal(w.answer('/a', album('/a')), true)
  assert.equal(w.answer('/a', album('/a')), false)
  assert.deepEqual(await p, album('/a'))
})

test('reset settles pending requests with null and forgets owed scans', async () => {
  const w = scanWaiter(() => {}, 1000)
  const p = w.request('/a')
  w.reset()
  assert.equal(await p, null)
  assert.equal(w.answer('/a', album('/a')), false)
})

test('path-list scans match echoed lists, share requests and fall back on timeout or reset', async () => {
  const sent: string[][] = []
  const w = scanWaiter<AlbumTrack[], string[]>((paths) => { sent.push(paths) }, 5, JSON.stringify)
  const paths = ['/a.wav', '/missing.wav', '/a.wav']
  const a = w.request(paths)
  const b = w.request([...paths])
  assert.deepEqual(sent, [paths])
  assert.equal(w.answer([...paths].reverse().slice(1), []), false)
  const tracks = [{ path: '/a.wav', title: 'Title', artist: 'Artist', trackNo: 1, durationMs: 1000 }]
  assert.equal(w.answer([...paths], tracks), true)
  assert.deepEqual(await Promise.all([a, b]), [tracks, tracks])
  assert.equal(await w.request(['/timeout.wav']), null)
  assert.equal(w.answer(['/timeout.wav'], []), true)
  const pending = w.request(['/reset.wav'])
  w.reset()
  assert.equal(await pending, null)
  assert.equal(w.answer(['/reset.wav'], []), false)
})
