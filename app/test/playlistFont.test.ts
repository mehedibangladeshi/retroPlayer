import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { PLAYLIST } from '../src/shared/layout.ts'

// The playlist uses the bundled Montserrat variable font (SIL OFL) for the album heading and song rows.
const viewSrc = readFileSync(new URL('../src/renderer/src/views/PlaylistView.tsx', import.meta.url), 'utf8')
// Drop comments so explanatory text cannot trip the source checks.
// A block comment starts at whitespace, so the '/*' inside a glob string is kept.
const code = viewSrc.replace(/(^|\s)\/\*[\s\S]*?\*\//g, '$1').replace(/\/\/[^\n]*/g, '')

test('playlist font family is Montserrat', () => {
  assert.equal(PLAYLIST.FONT_FAMILY, 'Montserrat')
})

test('playlist text has fixed screen sizes, picked from a preview: heading 16 px, songs 13 px', () => {
  assert.deepEqual(PLAYLIST.TEXT_PX, { heading: 16, row: 13, lineHeight: 1.3 })
})

const headingCode = readFileSync(new URL('../src/renderer/src/views/playlistHeading.ts', import.meta.url), 'utf8')
test('playlist joins artist and title with an en dash, not a hyphen', () => {
  assert.equal(headingCode.includes("' – '"), true)
  assert.equal(headingCode.includes("' - '"), false)
  assert.equal(code.includes("' - '"), false)
  assert.equal(code.includes('` - `'), false)
  assert.equal(code.includes('${artist} - '), false)
})

test('playlist font stack falls back to sans-serif', () => {
  assert.equal(code.includes('sans-serif'), true)
  assert.equal(code.includes('monospace'), false)
})

test('playlist view imports the bundled Montserrat variable font', () => {
  assert.equal(code.includes('Montserrat-VariableFont_wght.ttf'), true)
  assert.equal(code.includes('AnotherTypewriter'), false)
})

test('bundled playlist font files are Montserrat and its licence only', () => {
  const dir = new URL('../../assets/ui/playlist/fonts/', import.meta.url)
  assert.equal(existsSync(new URL('Montserrat-VariableFont_wght.ttf', dir)), true)
  assert.equal(existsSync(new URL('Montserrat-OFL.txt', dir)), true)
  assert.equal(existsSync(new URL('AnotherTypewriter.ttf', dir)), false)
})
