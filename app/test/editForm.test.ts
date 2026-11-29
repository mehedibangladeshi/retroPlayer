import { test } from 'node:test'
import assert from 'node:assert/strict'
import { backgroundPosition, initialForm, offsetFromDrag, pickCover, resetForm, toSave } from '../src/renderer/src/views/editForm.ts'
import { readFileSync } from 'node:fs'
import * as editForm from '../src/renderer/src/views/editForm.ts'

const state = { dir: '/m/a', defaultText: 'A', cover: null, defaultCover: null, design: null, custom: { cover: 'x.jpg' } }

test('initialForm defaults: red design, centred, no solid colour, no ink', () => {
  const f = initialForm(state)
  assert.equal(f.design, 'red')
  assert.equal(f.spineOffset, 0.5)
  assert.equal(f.spineMode, 'cover')
  assert.equal(f.ink, null)
  assert.equal(f.text, state.defaultText)
  assert.equal(f.spineStyle, undefined)
  assert.equal(f.clearCover, false)
})

test('initialForm copies saved spine style', () => {
  const spineStyle = { bold: true, align: 'end' as const, size: 'large' as const, css: 'letter-spacing: 2px' }
  const f = initialForm({ ...state, custom: { ...state.custom, spineStyle } })
  assert.deepEqual(f.spineStyle, spineStyle)
})

test('resetForm keeps the selected design and clears every editable field and picked cover', () => {
  const edited = { ...initialForm(state), design: 'blue' as const, spineMode: 'solid' as const, spineColor: '#123456', ink: '#abcdef', text: 'Custom', spineOffset: 0.8, token: 'picked', spineStyle: { bold: true } }
  const reset = resetForm(edited)
  assert.deepEqual(reset, { design: 'blue', spineMode: 'cover', spineColor: '#c0392b', ink: null, text: '', spineOffset: 0.5, token: null, clearCover: true, spineStyle: undefined })
  assert.ok(!('coverToken' in toSave(state, resetForm(edited, state.defaultText))))
  assert.equal(edited.token, 'picked')
  assert.equal(edited.text, 'Custom')
})

test('toSave sends clearCover only after Reset; a new pick clears the flag', () => {
  const initial = initialForm(state)
  assert.ok(!('clearCover' in toSave(state, initial)))
  const reset = resetForm(initial, state.defaultText)
  assert.equal(toSave(state, reset).clearCover, true)
  const picked = pickCover(reset, 'tok')
  assert.equal(picked.clearCover, false)
  assert.equal(picked.token, 'tok')
  assert.ok(!('clearCover' in toSave(state, picked)))
  assert.equal(toSave(state, picked).coverToken, 'tok')
})

test('toSave never carries a cover, and omits the token unless a cover was picked', () => {
  const s = toSave(state, initialForm(state))
  assert.ok(!('cover' in s.custom))
  assert.ok(!('coverToken' in s))
  assert.equal(s.dir, '/m/a')
  assert.equal(toSave(state, { ...initialForm(state), token: 't1' }).coverToken, 't1')
})

test('toSave trims visible text', () => {
  assert.equal(toSave(state, { ...initialForm(state), text: '  Hi  ' }).custom.text, 'Hi')
})

test('blank titles keep the preview fallback but refuse Save for folders and Mixtapes', () => {
  for (const text of ['', '<b></b>', ' <i> \t </i><br> ', '   ']) {
    assert.equal(editForm.effectiveTitle(text, state.defaultText), state.defaultText)
    for (const s of [state, { ...state, kind: 'mixtape' as const }]) {
      assert.throws(() => toSave(s, { ...initialForm(s), text }), { message: 'Title cannot be blank.' })
    }
  }
  assert.equal(editForm.effectiveTitle(' <b>Hi</b> ', state.defaultText), '<b>Hi</b>')
})

test('kind-driven edit sections keep folder fields and omit cassette design for Mixtapes', () => {
  assert.deepEqual(editForm.sectionsFor(state), ['cover', 'colours', 'title', 'cassette'])
  assert.deepEqual(editForm.sectionsFor({ ...state, kind: 'mixtape' }), ['cover', 'colours', 'title'])
})

test('toSave keeps spineColor only in solid mode, ink only when non-null', () => {
  const f = { ...initialForm(state), spineColor: '#112233' }
  assert.ok(!('spineColor' in toSave(state, f).custom))
  assert.equal(toSave(state, { ...f, spineMode: 'solid' }).custom.spineColor, '#112233')
  assert.ok(!('ink' in toSave(state, f).custom))
  assert.equal(toSave(state, { ...f, ink: '#ffffff' }).custom.ink, '#ffffff')
})

test('toSave includes a non-empty spine style and omits empty or undefined style', () => {
  const f = initialForm(state)
  assert.ok(!('spineStyle' in toSave(state, f).custom))
  assert.ok(!('spineStyle' in toSave(state, { ...f, spineStyle: {} }).custom))
  assert.deepEqual(toSave(state, { ...f, spineStyle: { italic: true, css: 'letter-spacing: 2px' } }).custom.spineStyle,
    { italic: true, css: 'letter-spacing: 2px' })
})

test('deprecated CSS and solid compatibility shims are removed', () => {
  assert.ok(!('cssError' in editForm))
  const source = readFileSync(new URL('../src/renderer/src/views/editForm.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /\bsolid\??\s*:\s*boolean/)
})

test('initialForm keeps an override and derives normalised saved colour modes', () => {
  const f = initialForm({ ...state, custom: { text: 'Edited', spineColor: '#ABCDEF', ink: '#FEDCBA' } })
  assert.equal(f.text, 'Edited')
  assert.equal(f.spineMode, 'solid')
  assert.equal(f.spineColor, '#abcdef')
  assert.equal(f.ink, '#fedcba')
})

test('toSave omits default-equal text and caps edited titles at 200 characters', () => {
  assert.ok(!('text' in toSave(state, { ...initialForm(state), text: '  A  ' }).custom))
  assert.equal(toSave(state, { ...initialForm(state), text: `  ${'B'.repeat(201)}  ` }).custom.text, 'B'.repeat(200))
})

test('picking a spine colour atomically selects solid and saves it', () => {
  const original = initialForm(state)
  const picked = editForm.pickSpineColor(original, '#ABCDEF')
  assert.equal(picked.spineMode, 'solid')
  assert.equal(picked.spineColor, '#abcdef')
  assert.equal(original.spineMode, 'cover')
  assert.equal(toSave(state, picked).custom.spineColor, '#abcdef')
  assert.ok(!('spineColor' in toSave(state, { ...picked, spineMode: 'cover' }).custom))
})

test('toSave compares trimmed title and default title', () => {
  const padded = { ...state, defaultText: '  A  ' }
  assert.ok(!('text' in toSave(padded, { ...initialForm(padded), text: ' A ' }).custom))
})

test('empty ink means Auto when loaded, picked or saved', () => {
  assert.equal(initialForm({ ...state, custom: { ink: '' } }).ink, null)
  assert.equal(editForm.pickInk(initialForm(state), '').ink, null)
  assert.ok(!('ink' in toSave(state, { ...initialForm(state), ink: '' }).custom))
})

test('Reset restores the default title for the editable field', () => {
  const reset = resetForm({ ...initialForm(state), text: 'Edited' }, state.defaultText)
  assert.equal(reset.text, state.defaultText)
  assert.ok(!('text' in toSave(state, reset).custom))
})

test('picking ink normalises and saves it; Auto removes the override without mutation', () => {
  const original = initialForm(state)
  const picked = editForm.pickInk(original, '#ABCDEF')
  assert.equal(picked.ink, '#abcdef')
  assert.equal(toSave(state, picked).custom.ink, '#abcdef')
  assert.equal(original.ink, null)
  const auto = editForm.pickInk(picked, null)
  assert.equal(auto.ink, null)
  assert.ok(!('ink' in toSave(state, auto).custom))
  assert.equal(picked.ink, '#abcdef')
})

test('loaded CSS passes through saving without mutation', () => {
  const spineStyle = { bold: true, css: 'letter-spacing: 2px' }
  const f = initialForm({ ...state, custom: { spineStyle } })
  assert.notEqual(f.spineStyle, spineStyle)
  const saved = toSave(state, f)
  assert.deepEqual(saved.custom.spineStyle, spineStyle)
  assert.notEqual(saved.custom.spineStyle, f.spineStyle)
})

test('border width round-trips; None removes the key and preserves other formatting', () => {
  const original = { ...initialForm(state), spineStyle: { bold: true } }
  for (const width of ['thin', 'medium', 'thick'] as const) {
    const picked = editForm.pickBorderWidth(original, width)
    const saved = toSave(state, picked)
    assert.deepEqual(saved.custom.spineStyle, { bold: true, border: { width } })
    assert.deepEqual(initialForm({ ...state, custom: saved.custom }).spineStyle, picked.spineStyle)
    const none = editForm.pickBorderWidth(picked, 'none')
    assert.deepEqual(none.spineStyle, { bold: true })
    assert.ok(!('border' in toSave(state, none).custom.spineStyle!))
    assert.deepEqual(picked.spineStyle?.border, { width })
  }
  assert.deepEqual(original.spineStyle, { bold: true })
  assert.equal(editForm.pickBorderWidth(editForm.pickBorderWidth(initialForm(state), 'thin'), 'none').spineStyle, undefined)
})

test('border colour pick is custom atomically; Auto omits colour and width changes keep custom colour', () => {
  const original = editForm.pickBorderWidth(initialForm(state), 'thin')
  const custom = editForm.pickBorderColor(original, '#ABCDEF')
  assert.deepEqual(custom.spineStyle?.border, { width: 'thin', color: '#abcdef' })
  const saved = toSave(state, custom)
  assert.deepEqual(initialForm({ ...state, custom: saved.custom }).spineStyle, custom.spineStyle)
  assert.deepEqual(editForm.pickBorderWidth(custom, 'thick').spineStyle?.border, { width: 'thick', color: '#abcdef' })
  const auto = editForm.pickBorderColor(custom, null)
  assert.deepEqual(toSave(state, auto).custom.spineStyle?.border, { width: 'thin' })
  assert.ok(!('color' in auto.spineStyle!.border!))
  assert.deepEqual(original.spineStyle?.border, { width: 'thin' })
  assert.deepEqual(custom.spineStyle?.border, { width: 'thin', color: '#abcdef' })
  assert.equal(editForm.pickBorderColor(initialForm(state), '#abcdef').spineStyle, undefined)
})

test('offsetFromDrag clamps to 0..1', () => {
  assert.equal(offsetFromDrag(-10, 300, 40), 0)
  assert.equal(offsetFromDrag(999, 300, 40), 1)
  assert.equal(offsetFromDrag(130, 300, 40), 0.5)
  assert.equal(offsetFromDrag(5, 40, 40), 0.5)
})

test('backgroundPosition maps the offset to a percentage', () => {
  assert.equal(backgroundPosition(0.25), '25% 50%')
})
