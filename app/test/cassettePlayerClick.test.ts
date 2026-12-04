import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

const source = readFileSync(new URL('../src/renderer/src/views/CassettePlayer.tsx', import.meta.url), 'utf8')
// Load only the pure decision function: Node does not load TSX or Vite artwork imports.
test('cassette click preserves the menu after editing and toggles the existing Open menu on fallback', async () => {
  const fn = source.match(/export function cassetteClickMenuOpen\([^]*?\n\}/)?.[0]
  assert.ok(fn, 'export the pure cassette click decision')
  const { cassetteClickMenuOpen } = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(fn))}`)
  for (const menuOpen of [true, false]) {
    assert.equal(cassetteClickMenuOpen(true, menuOpen), menuOpen)
    assert.equal(cassetteClickMenuOpen(false, menuOpen), !menuOpen)
  }
})

test('cassette click awaits editPlayingAlbum before applying the fallback decision', () => {
  assert.match(source, /const clickCassette = async \(\): Promise<void> => \{\s*const opened = await window\.retro\.editPlayingAlbum\(\)\s*if \(!opened\) setMenuOpen\(\(open\) => cassetteClickMenuOpen\(opened, open\)\)\s*\}/)
  assert.match(source, /onClick=\{\(\) => void clickCassette\(\)\}/)
})
