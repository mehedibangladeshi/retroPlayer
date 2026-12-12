import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ABOUT_PARAGRAPHS, BKASH_NUMBER } from '../src/shared/about.ts'

test('About preserves the three approved paragraphs', () => {
  assert.deepEqual(ABOUT_PARAGRAPHS, [
    'Cassette Player Retro (CPR) is a joint effort by Alex and the Monsters and Mehedi Hasan Bangladeshi.',
    'Built to reconnect you with your music through album-focused listening. Discover overlooked tracks, appreciate entire albums, and fall in love with music again.',
    'More than a retro gimmick. A different way to experience music.',
  ])
})

test('Donate preserves the bKash number including its leading zero', () => {
  assert.equal(BKASH_NUMBER, '01677001494')
})

for (const view of ['About', 'Donate']) {
  test(`${view} has one childless drag strip before its window controls`, () => {
    const base = new URL(`../src/renderer/src/views/${view}View`, import.meta.url)
    const source = readFileSync(new URL(`${base.href}.tsx`), 'utf8')
    const css = readFileSync(new URL(`${base.href}.css`), 'utf8')
    const strip = `${view.toLowerCase()}-titlebar`
    assert.deepEqual(css.match(/[^{}]+\{[^{}]*-webkit-app-region[^{}]*\}/g)?.map((rule) => rule.trim()), [
      `.${strip} { -webkit-app-region: drag; }`,
    ])
    assert.match(source, new RegExp(`<div className="${strip}"[^>]*/>\\s*<button[^>]*aria-label="Close`))
    assert.doesNotMatch(source, /toggleShade/) // dialogs do not shade
    assert.doesNotMatch(source, /WebkitAppRegion|onDoubleClick/)
  })
}
