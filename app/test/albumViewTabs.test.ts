import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Relative luminance of a #rrggbb colour (sRGB, 0..1); enough to order the tab plates.
const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const css = readFileSync(new URL('../src/renderer/src/views/AlbumView.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const background = (selector: string): string => {
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, s]) => s.trim() === selector)
  const hit = rule?.[2].match(/(?:^|[\s;{])background\s*:\s*(#[0-9a-fA-F]{6})\s*;/)
  assert.ok(hit, `${selector} sets a hex background`)
  return hit[1]
}

test('album tabs: a pressed tab is lighter than an idle one (a lifted folder tab joined to the rule)', () => {
  assert.ok(lum(background('.al-tab[aria-pressed=true]')) > lum(background('.al-tab')))
})
