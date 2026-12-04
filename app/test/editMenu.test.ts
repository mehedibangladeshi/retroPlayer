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
