import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

// Node does not load TSX. Load only the exported pure function, without React or CSS.
async function menuItems() {
  const source = readFileSync(new URL('../src/renderer/src/views/TrackRows.tsx', import.meta.url), 'utf8')
  const declaration = source.match(/^export function mixtapeMenuItems\([\s\S]*?^}/m)?.[0]
  assert.ok(declaration, 'TrackRows exports the pure menu-items function')
  const module = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(declaration))}`)
  return module.mixtapeMenuItems
}

test('Mixtape menu preserves existing names and ids and ends with New Mixtape', async () => {
  const items = await menuItems()
  const mixtapes = [{ id: 'one', name: 'Road trip' }, { id: 'two', name: 'Road trip' }]
  assert.deepEqual(items(mixtapes), [
    { id: 'one', label: 'Road trip' },
    { id: 'two', label: 'Road trip' },
    { id: null, label: 'New mixtape…' }
  ])
  assert.deepEqual(mixtapes, [{ id: 'one', name: 'Road trip' }, { id: 'two', name: 'Road trip' }])
  assert.deepEqual(items([]), [{ id: null, label: 'New mixtape…' }])
})
