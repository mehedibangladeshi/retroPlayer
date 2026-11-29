import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseEvent } from '../src/main/ndjson.ts'
import { wantsEvent } from '../src/main/eventFanout.ts'
import { lyricsCache } from '../src/shared/lyrics.ts'
import type { LyricsEvent } from '../src/shared/protocol.ts'
const none = (loadId: number, path = '/a.wav'): LyricsEvent => ({ v: 1, type: 'lyrics', path, loadId, lyrics: { kind: 'none' } })
test('v1 lyrics reach hidden windows, ignore unknown fields and replay the current generation', () => {
  const cache = lyricsCache()
  const event = { ...none(1), future: true }
  assert.deepEqual(parseEvent(JSON.stringify(event)), event)
  assert.equal(wantsEvent('lyrics', { visible: false, minimized: true }), true)
  assert.equal(cache.accept(event), true)
  const result: LyricsEvent = { ...none(1), lyrics: { kind: 'plain', text: '<b>Copper spool</b>' } }
  assert.equal(cache.accept(result), true)
  assert.deepEqual(cache.current(), result)
  assert.equal(cache.accept(none(2)), true) // same-path reload clears previous content
  assert.equal(cache.accept(result), false)
  assert.deepEqual(cache.current(), none(2))
  assert.equal(cache.accept({ ...none(3, '/b.wav'), lyrics: { kind: 'timed', cues: [] } }), false)
  assert.equal(cache.accept(none(3, '/b.wav')), true)
  assert.equal(cache.accept({ ...none(3), lyrics: { kind: 'plain', text: 'wrong path' } }), false)
  assert.equal(cache.accept(none(2)), false)
  assert.deepEqual(cache.current(), none(3, '/b.wav'))
  cache.clear()
  assert.equal(cache.current(), null)
  assert.equal(cache.accept(none(1)), true) // restarted process
})

test('plain lyrics presentation preserves literal text and clears on every replacement', async () => {
  const { plainLyricsText } = await import('../src/shared/lyrics.ts')
  const plain: LyricsEvent = { ...none(1), lyrics: { kind: 'plain', text: '<img src=x onerror=alert(1)>\n\nটেপ পরীক্ষা\n' } }
  assert.equal(plainLyricsText(plain, '/a.wav'), '<img src=x onerror=alert(1)>\n\nটেপ পরীক্ষা\n')
  assert.equal(plainLyricsText(plain, '/b.wav'), null)
  assert.equal(plainLyricsText(none(2), '/a.wav'), null)
  assert.equal(plainLyricsText(null, '/a.wav'), null)
})

test('a late window establishes the cached identity before replaying plain lyrics', () => {
  const main = lyricsCache(), late = lyricsCache()
  main.accept(none(7))
  const plain: LyricsEvent = { ...none(7), lyrics: { kind: 'plain', text: 'Copper spool\n\nPaper moon' } }
  main.accept(plain)
  const replay = main.replay()
  assert.deepEqual(replay, [none(7), plain])
  for (const event of replay) assert.equal(late.accept(event), true)
  assert.deepEqual(late.current(), plain)
  main.accept(none(8))
  assert.deepEqual(main.replay(), [none(8)])
  main.clear()
  assert.deepEqual(main.replay(), [])
})

test('malformed lyrics payloads are ignored without throwing or poisoning the cache', t => {
  t.mock.method(console, 'error', () => {})
  const cache = lyricsCache()
  cache.accept(none(1))
  for (const lyrics of [null, undefined, [], {}, { kind: 'plain', text: null }, { kind: 'timed', cues: null }, { kind: 'timed', cues: [null] }]) {
    const malformed = { ...none(2), lyrics } as unknown as LyricsEvent
    assert.equal(parseEvent(JSON.stringify(malformed)), null)
    assert.equal(cache.accept(malformed), false)
    assert.deepEqual(cache.current(), none(1))
  }
})
