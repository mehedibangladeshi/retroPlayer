import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contextMenu } from '../src/main/contextMenu.ts'
import { SHORTCUTS } from '../src/shared/shortcuts.ts'

test('Settings lists each shortcut key once', () => {
  assert.ok(SHORTCUTS.length > 0)
  assert.equal(new Set(SHORTCUTS.map(({ key }) => key)).size, SHORTCUTS.length)
})

test('Settings shortcuts match the menu keys and actions', () => {
  const menu = contextMenu([], () => {}, { reset: () => {}, fillGaps: () => {} }, { db: 0, set: () => {} })
  const shortcuts = menu.find(({ label }) => label === 'Keyboard Shortcuts')?.submenu
  assert.ok(Array.isArray(shortcuts))
  const menuEntries = shortcuts.filter(({ type }) => type !== 'separator').map(({ accelerator, label }) => `${accelerator}: ${label}`)
  const settingsEntries = SHORTCUTS.flatMap(({ key, actions }) => actions.map(action => `${key}: ${action}`))
  assert.deepEqual(settingsEntries.sort(), menuEntries.sort())
})
