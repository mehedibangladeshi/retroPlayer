import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const view = readFileSync(new URL('../src/renderer/src/views/AlbumView.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/renderer/src/views/AlbumView.css', import.meta.url), 'utf8')

test('plain and synced lyrics share the size setting, including the active cue', () => {
  assert.match(view, /<section className="al-lyrics"[^\n]*'--lyric-size': `\$\{lyricsFontSize\(lyricsSize\)\}px`/)
  assert.match(css, /\.al-lyrics-plain \{[^}]*font-size: var\(--lyric-size\)/)
  assert.match(css, /\.al-lyrics-sync \{[^}]*font-size: var\(--lyric-size\)/)
  assert.match(css, /\.al-lyric-line \{[^}]*font: 600 1em\//)
  assert.match(css, /\.al-lyric-line\.cur \{[^}]*font-size: 1\.3em/)
})

test('cover edit buttons reveal on cover-area hover or keyboard focus', () => {
  assert.match(view, /<div className="al-cover-controls" style=\{box\(A\.COVER\)\}>\s*<button[^>]*className="al-coveredit"[\s\S]*?<button[^>]*className="al-coveredit"/)
  assert.match(css, /\.al-cover-controls:hover \.al-coveredit, \.al-coveredit:focus-visible \{ opacity: 0\.92;/)
  assert.doesNotMatch(css, /\.al-stage:hover[^{}]*\.al-coveredit/)
})
