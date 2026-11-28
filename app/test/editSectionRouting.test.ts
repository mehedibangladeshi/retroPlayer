import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sectionOf } from '../src/renderer/src/views/editSections.ts'

test('sectionOf selects each requested edit section', () => {
  assert.equal(sectionOf({ section: 'cover' }), 'cover')
  assert.equal(sectionOf({ section: 'colours' }), 'colours')
  assert.equal(sectionOf({ section: 'title' }), 'title')
  assert.equal(sectionOf({ section: 'cassette' }), 'cassette')
})

test('sectionOf defaults to cover when the initial or retargeted state omits a section', () => {
  assert.equal(sectionOf({}), 'cover')
  assert.equal(sectionOf({ section: undefined }), 'cover')
  assert.equal(sectionOf({ section: 'cassette' }), 'cassette')
  assert.equal(sectionOf({}), 'cover')
})
