import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LYRICS_SIZES, lyricsFontSize, parseLyricsSize, stepLyricsSize } from '../src/shared/lyricsSize.ts'
import { imagePickOptions, imagePickerDir } from '../src/main/pickerDir.ts'

test('step 0 is today\'s 19px and sizes grow', () => {
  assert.equal(lyricsFontSize(0), 19)
  assert.deepEqual([...LYRICS_SIZES].sort((a, b) => a - b), [...LYRICS_SIZES])
})

test('parseLyricsSize clamps and defaults', () => {
  const max = LYRICS_SIZES.length - 1
  assert.equal(parseLyricsSize(undefined), 0)
  assert.equal(parseLyricsSize('2'), 0)
  assert.equal(parseLyricsSize(1.5), 0)
  assert.equal(parseLyricsSize(-3), 0)
  assert.equal(parseLyricsSize(99), max)
  assert.equal(parseLyricsSize(2), 2)
})

test('A-/A+ step and stop at the ends', () => {
  const max = LYRICS_SIZES.length - 1
  assert.equal(stepLyricsSize(0, -1), 0)
  assert.equal(stepLyricsSize(0, 1), 1)
  assert.equal(stepLyricsSize(max, 1), max)
  assert.equal(stepLyricsSize(max, -1), max - 1)
})

test('image picker prefers an existing lastImageDir, else the album dir', () => {
  const exists = (d: string): boolean => d !== '/gone'
  assert.equal(imagePickerDir({ albumDir: '/album', lastOpenDir: undefined, lastImageDir: '/photos', exists }), '/photos')
  assert.equal(imagePickerDir({ albumDir: '/album', lastOpenDir: undefined, lastImageDir: '/gone', exists }), '/album')
  assert.equal(imagePickerDir({ albumDir: '/album', lastOpenDir: undefined, exists }), '/album')
  assert.equal(imagePickOptions({ albumDir: '/album', lastOpenDir: undefined, lastImageDir: '/photos', exists }).defaultPath, '/photos')
})
