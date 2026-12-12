import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseRack, editAlbum } from '../src/main/rack.ts'
import { saveFlapTheme } from '../src/main/flapTheme.ts'
import { contrastRatio, contrastGrade, isReadable, parseFlapTheme, FLAP_THEME_PAIRS, coverFlapTheme } from '../src/shared/flapTheme.ts'
import type { FlapState } from '../src/shared/jFlap.ts'

const theme = { bg: '#f3ecdc', text: '#2b2118' }
const entry = { dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1 }
const state: FlapState = { dir: '/a', revision: 2, open: true, eligible: true, reveal: false, draft: null, message: null, pages: [] }

test('description themes require two six-digit hex colours', () => {
  assert.deepEqual(parseFlapTheme({ bg: '#F3ECDC', text: '#2B2118', extra: 'ignored' }), theme)
  for (const colour of ['red', '#fff', '#12345678', '#123456\n', 'var(--ink)', '', 42, null, undefined]) {
    assert.equal(parseFlapTheme({ ...theme, bg: colour }), undefined)
    assert.equal(parseFlapTheme({ ...theme, text: colour }), undefined)
  }
  for (const value of [null, [], 'Slate', { bg: theme.bg }]) assert.equal(parseFlapTheme(value), undefined)
})

test('contrast uses WCAG luminance and grades the unrounded ratio at 3, 4.5 and 7', () => {
  assert.equal(contrastRatio({ bg: '#000000', text: '#ffffff' }), 21)
  assert.equal(contrastRatio({ bg: '#ffffff', text: '#000000' }), 21)
  assert.equal(contrastRatio({ bg: '#ffffff', text: '#ffffff' }), 1)
  assert.equal(contrastGrade(2.99), 'Low')
  assert.equal(contrastGrade(3), 'Large only')
  assert.equal(contrastGrade(4.49), 'Large only')
  assert.equal(contrastGrade(4.5), 'AA')
  assert.equal(contrastGrade(6.99), 'AA')
  assert.equal(contrastGrade(7), 'AAA')
  assert.equal(isReadable(4.49), false)
  assert.equal(isReadable(4.5), true)
  assert.ok(FLAP_THEME_PAIRS.every(pair => isReadable(contrastRatio(pair))))
  for (const cover of ['#ffffff', '#000000', '#75abcc']) assert.ok(isReadable(contrastRatio(coverFlapTheme(cover))))
})

test('rack migration sanitises description themes and keeps unrelated overrides', () => {
  const saved = parseRack({ entries: [{ ...entry, custom: { accent: '#112233', flapTheme: { ...theme, bg: '#F3ECDC' } } }] })
  assert.deepEqual(saved.entries[0].custom, { accent: '#112233', flapTheme: theme })
  const malformed = parseRack({ entries: [{ ...entry, custom: { accent: '#112233', flapTheme: { ...theme, text: 'blue' } } }] })
  assert.deepEqual(malformed.entries[0].custom, { accent: '#112233' })
  assert.deepEqual(editAlbum(saved, '/a', entry, 'blue', {}).entries[0].custom?.flapTheme, theme)
})

test('saving and resetting a description theme affects only the open, authorised album', () => {
  const original = { accent: '#112233', pages: [{ type: 'text', title: 'Notes' }] }
  const rack = parseRack({ entries: [{ ...entry, custom: original }, { ...entry, dir: '/b' }] })
  const request = { dir: state.dir, revision: state.revision, theme: { ...theme, text: '#2B2118' } }
  const saved = saveFlapTheme(rack, state, true, request)
  assert.deepEqual(saved.entries[0].custom, { ...original, flapTheme: theme })
  assert.equal(saved.entries[1], rack.entries[1])
  assert.deepEqual(parseRack(JSON.parse(JSON.stringify(saved))), saved)
  assert.deepEqual(saveFlapTheme(saved, state, true, { ...request, theme: null }), rack)
  assert.throws(() => saveFlapTheme(rack, state, false, request))
  assert.throws(() => saveFlapTheme(rack, { ...state, open: false }, true, request))
  assert.throws(() => saveFlapTheme(rack, { ...state, eligible: false }, true, request))
  assert.throws(() => saveFlapTheme(rack, state, true, { ...request, revision: 1 }))
  assert.throws(() => saveFlapTheme(rack, state, true, { ...request, dir: '/b' }))
  assert.throws(() => saveFlapTheme({ ...rack, entries: [] }, state, true, request))
  assert.throws(() => saveFlapTheme(rack, state, true, { ...request, theme: { ...theme, bg: 'black' } }))
  assert.throws(() => saveFlapTheme(rack, state, true, { ...request, theme: undefined }))
})

test('pairs below 2:1 are never stored or loaded, presets and cover themes are unaffected', () => {
  assert.equal(parseFlapTheme({ bg: '#336699', text: '#336699' }), undefined)
  assert.equal(parseFlapTheme({ bg: '#ffffff', text: '#eeeeee' }), undefined)
  assert.deepEqual(parseFlapTheme({ bg: '#000000', text: '#777777' }), { bg: '#000000', text: '#777777' })
  for (const pair of FLAP_THEME_PAIRS) assert.ok(parseFlapTheme({ bg: pair.bg, text: pair.text }))
  assert.equal(parseRack({ entries: [{ ...entry, custom: { flapTheme: { bg: '#123456', text: '#123456' } } }] }).entries[0].custom, undefined)
  const rack = parseRack({ entries: [{ ...entry }] })
  assert.throws(() => saveFlapTheme(rack, state, true, { dir: state.dir, revision: state.revision, theme: { bg: '#123456', text: '#123456' } }), /too low/i)
})
