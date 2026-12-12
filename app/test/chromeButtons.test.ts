import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CHROME_BTN_PX, CHROME_SCALE, chromeRect } from '../src/shared/chrome.ts'
import { CHROME, PLAYLIST, POWER, RACK } from '../src/shared/layout.ts'

// One on-screen size for every window's minimize and close button: CHROME_BTN_PX (the player's 19 px at its design scale).
test('chromeRect keeps the centre and sizes the box to CHROME_BTN_PX on screen', () => {
  const r = chromeRect({ x: 100, y: 10, w: 30, h: 30 })
  assert.ok(Math.abs(r.w * CHROME_SCALE - CHROME_BTN_PX) < 1e-9 && r.h === r.w)
  assert.ok(Math.abs(r.x + r.w / 2 - 115) < 1e-9 && Math.abs(r.y + r.h / 2 - 25) < 1e-9)
})

test('player buttons are CHROME_BTN_PX design px', () => {
  for (const b of [CHROME.minimize, CHROME.close]) assert.deepEqual([b.w, b.h], [CHROME_BTN_PX, CHROME_BTN_PX])
})

// Playlist, rack and power draw at the fixed CHROME_SCALE, so design px * scale is screen px. (Album: owned by the album redesign.)
for (const [name, l] of Object.entries({ PLAYLIST, RACK, POWER })) {
  test(`${name} minimize and close are CHROME_BTN_PX on screen`, () => {
    for (const b of [l.MINIMIZE, l.CLOSE]) {
      assert.ok(Math.abs(b.w * CHROME_SCALE - CHROME_BTN_PX) < 1e-9, `${name} w ${b.w}`)
      assert.ok(Math.abs(b.h * CHROME_SCALE - CHROME_BTN_PX) < 1e-9, `${name} h ${b.h}`)
    }
  })
}

for (const [name, l] of Object.entries({ PLAYLIST, RACK, POWER })) {
  test(`${name} minimize and close hit boxes never overlap`, () => {
    assert.ok(l.MINIMIZE.x + l.MINIMIZE.w < l.CLOSE.x, `${name} minimize right ${l.MINIMIZE.x + l.MINIMIZE.w} vs close left ${l.CLOSE.x}`)
  })
}

const css = (f: string): string => readFileSync(new URL(`../src/renderer/src/views/${f}`, import.meta.url), 'utf8')
const rule = (src: string, sel: string): string => {
  const m = src.match(new RegExp(`(?:^|\\})\\s*${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'm'))
  assert.ok(m, `no ${sel} rule`)
  return m[1]
}
for (const [file, sel] of [['JFlapView.css', '.jf-chrome'], ['AboutView.css', '.info-chrome'], ['EditView.css', '.ed-close']]) {
  test(`${sel} in ${file} is CHROME_BTN_PX square`, () => {
    const body = rule(css(file), sel)
    assert.match(body, new RegExp(`width:\\s*${CHROME_BTN_PX}px`))
    assert.match(body, new RegExp(`height:\\s*${CHROME_BTN_PX}px`))
  })
}
