import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lyricsFileText, lyricsExtension, preferredLyrics } from '../src/shared/lyricsFile.ts'

test('lyrics files strip BOM, validate text and bound UTF-8 bytes', () => {
  assert.equal(lyricsFileText('\uFEFFHello\n\nবাংলা'), 'Hello\n\nবাংলা')
  assert.equal(lyricsFileText('a'.repeat(262144)).length, 262144)
  for (const value of ['', '  \n', 42, 'a\0b', 'é'.repeat(131073), '\ud800']) {
    assert.throws(() => lyricsFileText(value), /lyrics|UTF-8|256/i)
  }
})

test('timestamped lyrics choose lrc; plain text chooses txt', () => {
  assert.equal(lyricsExtension('[00:01.20]Hello'), '.lrc')
  assert.equal(lyricsExtension('Hello [not a timestamp]'), '.txt')
})

test('sidecar precedence is lrc, txt, then embedded', () => {
  const embedded = { kind: 'plain', text: 'tags' } as const
  assert.deepEqual(preferredLyrics('[00:01.00]Timed', 'Plain', embedded), { kind: 'timed', cues: [{ positionMs: 1000, text: 'Timed' }] })
  assert.deepEqual(preferredLyrics(null, 'Plain', embedded), { kind: 'plain', text: 'Plain' })
  assert.equal(preferredLyrics(null, null, embedded), embedded)
})
