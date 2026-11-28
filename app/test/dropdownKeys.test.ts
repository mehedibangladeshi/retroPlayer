import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keyAction, nextHighlight } from '../src/renderer/src/views/dropdownKeys.ts'

test('arrows move the highlight and clamp at both ends', () => {
  assert.equal(nextHighlight(1, 'ArrowDown', 3), 2)
  assert.equal(nextHighlight(1, 'ArrowUp', 3), 0)
  assert.equal(nextHighlight(2, 'ArrowDown', 3), 2)
  assert.equal(nextHighlight(0, 'ArrowUp', 3), 0)
  assert.equal(nextHighlight(-5, 'ArrowUp', 3), 0)
  assert.equal(nextHighlight(8, 'ArrowDown', 3), 2)
})

test('Home and End jump to the first and last options', () => {
  assert.equal(nextHighlight(1, 'Home', 4), 0)
  assert.equal(nextHighlight(1, 'End', 4), 3)
})

test('empty options have no highlight; single options stay at zero', () => {
  for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'x']) {
    assert.equal(nextHighlight(0, key, 0), -1)
    assert.equal(nextHighlight(0, key, 1), 0)
  }
  assert.equal(nextHighlight(1, 'x', 3), 1)
})

test('closed dropdown opens with Enter, Space or ArrowDown only', () => {
  for (const key of ['Enter', ' ', 'ArrowDown']) assert.equal(keyAction(key, false), 'open')
  for (const key of ['ArrowUp', 'Home', 'End', 'Escape', 'Tab', 'x']) {
    assert.equal(keyAction(key, false), 'none')
  }
})

test('open dropdown selects with Enter or Space', () => {
  for (const key of ['Enter', ' ']) assert.equal(keyAction(key, true), 'select')
})

test('open dropdown closes with Escape or Tab', () => {
  for (const key of ['Escape', 'Tab']) assert.equal(keyAction(key, true), 'close')
})

test('open dropdown moves with arrows, Home and End and ignores other keys', () => {
  for (const key of ['ArrowUp', 'ArrowDown', 'Home', 'End']) assert.equal(keyAction(key, true), 'move')
  for (const key of ['x', 'ArrowLeft', 'ArrowRight']) assert.equal(keyAction(key, true), 'none')
})
