import { test } from 'node:test'
import assert from 'node:assert/strict'
import { editMenu } from '../src/main/editMenu.ts'

test('editMenu: editable targets use native editing roles and the supplied enabled flags', () => {
  for (const enabled of [true, false]) {
    assert.deepEqual(editMenu({ isEditable: true, editFlags: { canCut: enabled, canCopy: !enabled, canPaste: enabled, canSelectAll: !enabled } }), [
      { role: 'cut', enabled },
      { role: 'copy', enabled: !enabled },
      { role: 'paste', enabled },
      { role: 'selectAll', enabled: !enabled }
    ])
  }
})

test('editMenu: non-editable targets leave the player menu in control', () => {
  assert.equal(editMenu({ isEditable: false, editFlags: { canCut: true, canCopy: true, canPaste: true, canSelectAll: true } }), null)
})

test('editMenu: a missing params object leaves the window menu in control', () => {
  assert.equal(editMenu(undefined), null)
})

test('editMenu: with a target, each item acts on that window directly instead of whichever window has focus', () => {
  const calls: string[] = []
  const target = { cut: () => calls.push('cut'), copy: () => calls.push('copy'), paste: () => calls.push('paste'), selectAll: () => calls.push('selectAll') }
  const items = editMenu({ isEditable: true, editFlags: { canCut: true, canCopy: true, canPaste: true, canSelectAll: true } }, target)!
  for (const item of items) (item.click as () => void)()
  assert.deepEqual(calls, ['cut', 'copy', 'paste', 'selectAll'])
})
