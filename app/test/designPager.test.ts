import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { pageSlots } from '../src/renderer/src/views/designPagerSlots.ts'
import { PAGE_SIZE, pageStart } from '../src/renderer/src/views/cassetteDesign.ts'
import { CASSETTE_DESIGNS } from '../src/shared/cassettes.ts'

test('the counter explicitly labels the current page and total pages', () => {
  const view = readFileSync(new URL('../src/renderer/src/views/DesignPager.tsx', import.meta.url), 'utf8')
  assert.match(view, /className="dp-indicator" aria-live="polite">Page \{total \? start \/ PAGE_SIZE \+ 1 : 0\} \/ \{Math\.ceil\(total \/ PAGE_SIZE\)\}/)
})

test('Red opens on the second of six pages, with the selected design visible', () => {
  const designs = [...CASSETTE_DESIGNS]
  const start = pageStart(designs.indexOf('red'))
  assert.equal(designs.length, 24)
  assert.equal(Math.ceil(designs.length / PAGE_SIZE), 6)
  assert.equal(start / PAGE_SIZE + 1, 2)
  assert.deepEqual(pageSlots(designs, start, PAGE_SIZE), ['pastel-green', 'red', 'white', 'yellow'])
  assert.equal(pageStart(designs.indexOf('black')), 0)
  assert.equal(pageStart(designs.indexOf('tape-to-tape')), 20)
})

test('design choices show layered previews above named captions in a two by two grid', () => {
  const view = readFileSync(new URL('../src/renderer/src/views/DesignPager.tsx', import.meta.url), 'utf8')
  const css = readFileSync(new URL('../src/renderer/src/views/DesignPager.css', import.meta.url), 'utf8')
  assert.match(view, /<span className="dp-art">\{renderTile\(design, design === value\)\}<\/span>\s*<span className="dp-name">\{design\.replaceAll\('-', ' '\)\}<\/span>/)
  assert.match(css, /\.dp-row\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);[^}]*grid-template-rows:\s*repeat\(2, auto\)/)
  assert.match(css, /\.dp-art\s*\{[^}]*position:\s*relative;[^}]*aspect-ratio:\s*1172\s*\/\s*684/)
  assert.match(css, /\.dp-name\s*\{[^}]*text-transform:\s*capitalize/)
  assert.match(css, /\.dp-tile\.dp-sel\s*\{[^}]*border-color:/)
  assert.match(css, /\.dp-tile:focus-visible/)
  assert.match(view, /aria-label="Previous design page"/)
  assert.match(view, /aria-label="Next design page"/)
  assert.match(view, /className="dp-indicator" aria-live="polite"/)
})

test('a design page has four ordered slots', () => {
  assert.deepEqual(pageSlots(['a', 'b', 'c', 'd', 'e'], 0, PAGE_SIZE), ['a', 'b', 'c', 'd'])
})

test('a short final page keeps empty slots to preserve tile width', () => {
  assert.deepEqual(pageSlots(['a', 'b', 'c', 'd', 'e', 'f'], 4, PAGE_SIZE), ['e', 'f', null, null])
})

test('an empty design list has four empty slots', () => {
  assert.deepEqual(pageSlots([], 0, PAGE_SIZE), [null, null, null, null])
})

// Windows resolves these extensionless imports without case sensitivity.
test('the pager component resolves without a competing TypeScript module on Windows', () => {
  const files = readdirSync(new URL('../src/renderer/src/views/', import.meta.url))
  const candidates = files.filter((file) => /^designpager\.tsx?$/i.test(file))
  assert.deepEqual(candidates, ['DesignPager.tsx'])
})
