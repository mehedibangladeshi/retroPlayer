import { test } from 'node:test'
import assert from 'node:assert/strict'
import { backgroundPosition, cssError, initialForm, offsetFromDrag, pickCover, resetForm, toSave } from '../src/renderer/src/views/editForm.ts'
import { CSS_MAX } from '../src/shared/spineStyle.ts'

const state = { dir: '/m/a', defaultText: 'A', cover: null, defaultCover: null, design: null, custom: { cover: 'x.jpg' } }

test('initialForm defaults: red design, centred, no solid colour, no ink', () => {
  const f = initialForm(state)
  assert.equal(f.design, 'red')
  assert.equal(f.spineOffset, 0.5)
  assert.equal(f.solid, false)
  assert.equal(f.ink, null)
  assert.equal(f.text, '')
  assert.equal(f.spineStyle, undefined)
  assert.equal(f.clearCover, false)
})

test('initialForm copies saved spine style', () => {
  const spineStyle = { bold: true, align: 'end' as const, size: 'large' as const, css: 'letter-spacing: 2px' }
  const f = initialForm({ ...state, custom: { ...state.custom, spineStyle } })
  assert.deepEqual(f.spineStyle, spineStyle)
})

test('resetForm keeps the selected design and clears every editable field and picked cover', () => {
  const edited = { ...initialForm(state), design: 'blue' as const, solid: true, spineColor: '#123456', ink: '#abcdef', text: 'Custom', spineOffset: 0.8, token: 'picked', spineStyle: { bold: true } }
  const reset = resetForm(edited)
  assert.deepEqual(reset, { design: 'blue', solid: false, spineColor: '#c0392b', ink: null, text: '', spineOffset: 0.5, token: null, clearCover: true, spineStyle: undefined })
  assert.ok(!('coverToken' in toSave(state, reset)))
  assert.equal(edited.token, 'picked')
  assert.equal(edited.text, 'Custom')
})

test('toSave sends clearCover only after Reset; a new pick clears the flag', () => {
  const initial = initialForm(state)
  assert.ok(!('clearCover' in toSave(state, initial)))
  const reset = resetForm(initial)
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

test('toSave trims text and drops empty text', () => {
  assert.equal(toSave(state, { ...initialForm(state), text: '  Hi  ' }).custom.text, 'Hi')
  assert.ok(!('text' in toSave(state, { ...initialForm(state), text: '   ' }).custom))
})

test('toSave keeps spineColor only when the solid toggle is on, ink only when set', () => {
  const f = { ...initialForm(state), spineColor: '#112233' }
  assert.ok(!('spineColor' in toSave(state, f).custom))
  assert.equal(toSave(state, { ...f, solid: true }).custom.spineColor, '#112233')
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

test('cssError accepts empty and valid CSS, rejects unsafe or over-cap CSS', () => {
  assert.equal(cssError(''), null)
  assert.equal(cssError('letter-spacing: 2px'), null)
  assert.equal(typeof cssError('color: url(x)'), 'string')
  assert.equal(typeof cssError(`letter-spacing: ${'a'.repeat(CSS_MAX)}`), 'string')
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
