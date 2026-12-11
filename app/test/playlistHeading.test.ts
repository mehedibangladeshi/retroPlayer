import assert from 'node:assert/strict'
import test from 'node:test'
import { headingLines, playlistHeading } from '../src/renderer/src/views/playlistHeading.ts'

test('playlist heading omits year', () => {
  assert.equal(playlistHeading({ artist: 'Artist', title: 'Title', year: '1999' }), 'Artist – Title')
})

test('playlist heading handles missing artist or title', () => {
  assert.equal(playlistHeading({ artist: '', title: 'Title', year: '1999' }), 'Title')
  assert.equal(playlistHeading({ artist: 'Artist', title: '', year: null }), 'Artist')
  assert.equal(playlistHeading({ artist: '', title: '', year: null }), '')
})

test('headingLines counts the rendered lines, clamped to 1..3', () => {
  assert.equal(headingLines(30 + 6, 6, 30), 1)
  assert.equal(headingLines(60 + 6, 6, 30), 2)
  assert.equal(headingLines(90 + 6, 6, 30), 3)
  assert.equal(headingLines(150 + 6, 6, 30), 3)
  assert.equal(headingLines(0, 6, 30), 1)
})
