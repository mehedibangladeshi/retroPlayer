import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EDIT_SECTIONS, stepSection } from '../src/renderer/src/views/editSections.ts'

test('moves forward through edit sections', () => {
  assert.equal(stepSection('cover', 1), 'colours')
  assert.equal(stepSection('title', 1), 'cassette')
})

test('moves backward through edit sections', () => {
  assert.equal(stepSection('cassette', -1), 'title')
  assert.equal(stepSection('colours', -1), 'cover')
})

test('wraps around both ends', () => {
  assert.equal(stepSection(EDIT_SECTIONS[EDIT_SECTIONS.length - 1], 1), 'cover')
  assert.equal(stepSection(EDIT_SECTIONS[0], -1), 'cassette')
})
