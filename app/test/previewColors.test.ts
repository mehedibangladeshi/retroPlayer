import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nameColor, inkFor, hexRgb } from '../src/shared/spineColor.ts'
import { previewColors } from '../src/renderer/src/views/previewColors.ts'
import * as colors from '../src/renderer/src/views/previewColors.ts'

const form = { spineMode: 'cover' as const, spineColor: '#c0392b', ink: null, text: 'Album' }

test('solid preview uses the selected background even with a cover', () => {
  for (const hasCover of [false, true]) {
    assert.deepEqual(previewColors({ ...form, spineMode: 'solid' }, hasCover), {
      bg: form.spineColor, ink: inkFor(hexRgb(form.spineColor)),
    })
  }
})

test('no-cover preview uses the rack name colour instead of the saved solid colour', () => {
  const bg = nameColor(form.text)
  assert.deepEqual(previewColors(form, false), { bg, ink: inkFor(hexRgb(bg)) })
})

test('markup and plain titles have identical fallback colours', () => {
  assert.deepEqual(previewColors({ ...form, text: '<b>Album</b>' }, false), previewColors(form, false))
})

test('explicit ink wins for solid, fallback and cover previews', () => {
  for (const spineMode of ['solid', 'cover'] as const) {
    for (const hasCover of [false, true]) {
      assert.equal(previewColors({ ...form, spineMode, ink: '#123456' }, hasCover).ink, '#123456')
    }
  }
})

test('automatic ink follows background contrast', () => {
  assert.equal(previewColors({ ...form, spineMode: 'solid', spineColor: '#ffffff' }, false).ink, '#000000')
  assert.equal(previewColors({ ...form, spineMode: 'solid', spineColor: '#000000' }, true).ink, '#ffffff')
})

test('cover preview retains light automatic ink without sampling image pixels', () => {
  assert.equal(previewColors(form, true).ink, '#f4f4f0')
})

test('Custom ink seeds from real backgrounds and uses neutral white for a cover', () => {
  assert.equal(colors.customInkSeed(form, true), '#ffffff')
  assert.equal(colors.customInkSeed(form, false), inkFor(hexRgb(nameColor(form.text))))
  for (const hasCover of [false, true]) {
    assert.equal(colors.customInkSeed({ ...form, spineMode: 'solid', spineColor: '#ffffff' }, hasCover), '#000000')
    assert.equal(colors.customInkSeed({ ...form, spineMode: 'solid', spineColor: '#000000' }, hasCover), '#ffffff')
    assert.equal(colors.customInkSeed({ ...form, ink: '#123456' }, hasCover), '#123456')
  }
})
