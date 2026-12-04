import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
test('dependent satellite uses shared lifecycle, never shades, own-window authorization and no restored settings', () => {
  const main = read('main/index.ts')
  assert.match(main, /const satellites = \[playlist, album, rack, power, jflap\]/)
  assert.match(main, /hash: 'jflap'/)
  assert.doesNotMatch(read('shared/shade.ts'), /jflap:/)
  assert.doesNotMatch(read('main/settings.ts'), /jflapWindow/)
  assert.match(main, /IPC.jFlapToggle[\s\S]*?isFrom\(album.win, e\)/)
  assert.match(main, /IPC.jFlapEntry[\s\S]*?isFrom\(jflap.win, e\)/)
  const defaults = read('main/dock.ts').match(/const DEFAULT_DOCKS[\s\S]*?\n}/)![0]
  assert.doesNotMatch(defaults, /jflap/)
})
