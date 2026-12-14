import { test } from 'node:test'
import assert from 'node:assert/strict'
import { closesSearch, filterSpines } from '../src/shared/rackFilter.ts'
import type { Spine } from '../src/shared/rack.ts'

const spine = (text: string, searchText?: string): Spine => ({
  dir: `/${text}`, text, searchText, image: null, bg: '#000000', ink: '#ffffff', design: null,
})
const spines = [spine('Massive Attack - Mezzanine'), spine('<b>Road trip</b>', 'Björk - Homogenic'), spine('<b>Live Set</b>')]

test('rack search matches artist or album case-insensitively and preserves order', () => {
  assert.deepEqual(filterSpines(spines, '  MASSIVE  '), [spines[0]])
  assert.deepEqual(filterSpines(spines, 'bJÖrk'), [spines[1]])
  assert.deepEqual(filterSpines(spines, 'HOMOGENIC'), [spines[1]])
  assert.deepEqual(filterSpines(spines, 'e'), spines)
})

test('rack search falls back to readable spine text for legacy entries', () => {
  assert.deepEqual(filterSpines(spines, 'live set'), [spines[2]])
  assert.deepEqual(filterSpines(spines, '<b>'), [])
  assert.deepEqual(filterSpines(spines, 'no album matches'), [])
})

test('rack search leaves all spines visible for an empty or whitespace-only query', () => {
  assert.deepEqual(filterSpines(spines, ''), spines)
  assert.deepEqual(filterSpines(spines, '   '), spines)
})

test('closesSearch: a click outside or Escape closes; pointerdown, blur and clicks inside do not', () => {
  assert.equal(closesSearch({ type: 'click' }, false), true)
  assert.equal(closesSearch({ type: 'click' }, true), false)
  assert.equal(closesSearch({ type: 'keydown', key: 'Escape' }, true), true)
  assert.equal(closesSearch({ type: 'keydown', key: 'a' }, false), false)
  assert.equal(closesSearch({ type: 'pointerdown' }, false), false)
  assert.equal(closesSearch({ type: 'blur' }, false), false)
})

test('closesSearch: a click on a spine keeps the search (query and results), an empty-background click still closes it', () => {
  assert.equal(closesSearch({ type: 'click' }, false, true), false)
  assert.equal(closesSearch({ type: 'click' }, false, false), true)
  assert.equal(closesSearch({ type: 'keydown', key: 'Escape' }, false, true), true)
})
