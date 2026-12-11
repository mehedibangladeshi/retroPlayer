import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LYRICS_SIZES, lyricsFontSize, parseLyricsSize, stepLyricsSize } from '../src/shared/lyricsSize.ts'
import { imagePickOptions, imagePickerDir } from '../src/main/pickerDir.ts'

test('step 0 is the shared 25px default and each step is larger', () => {
  assert.equal(lyricsFontSize(0), 25)
  assert.ok(LYRICS_SIZES.every((size, step) => step === 0 || size > LYRICS_SIZES[step - 1]))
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
