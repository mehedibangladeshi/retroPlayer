import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ALBUM, tabRect } from '../src/shared/layout.ts'
import { CHROME_BTN_PX, CHROME_SCALE } from '../src/shared/chrome.ts'
import { SOUNDS } from '../src/shared/sounds.ts'

const css = readFileSync(new URL('../src/renderer/src/views/AlbumView.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const decl = (selector: string, prop: string): string => {
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, s]) => s.trim() === selector)
  const hit = rule?.[2].match(new RegExp(`(?:^|[\\s;{])${prop}\\s*:\\s*([^;]+);`))
  assert.ok(hit, `${selector} sets ${prop}`)
  return hit[1].trim()
}
const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((u) => (u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => { const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p); return (hi + 0.05) / (lo + 0.05) }

test('album window is the old body plus the tab strip', () => {
  assert.deepEqual(ALBUM.WINDOW, { w: 937, h: 937 + ALBUM.STRIP })
  assert.equal(ALBUM.COVER.y, 84.5 + ALBUM.STRIP)
})

test('tabs sit in a strip over the art width and stay 12 design px clear of the art frame', () => {
  const frameTop = ALBUM.FRAME_TOP
  for (let i = 0; i < 3; i++) for (const active of [false, true]) {
    const r = tabRect(i, active)
    assert.ok(r.y + r.h <= frameTop - 12, `tab ${i} active=${active} bottom ${r.y + r.h} vs frame ${frameTop}`)
    assert.ok(r.y >= 62, 'below the title bar')
    assert.ok(r.x >= ALBUM.RULE.x && r.x + r.w <= ALBUM.RULE.x + ALBUM.RULE.w, 'within the art width')
  }
  assert.ok(ALBUM.RULE.y + ALBUM.RULE.h <= frameTop - 12)
  assert.ok(tabRect(0, true).y < tabRect(0, false).y, 'the active tab is lifted')
})

test('tabs do not overlap each other', () => {
  for (let i = 0; i < 2; i++) assert.ok(tabRect(i, true).x + tabRect(i, true).w < tabRect(i + 1, true).x)
})

test('tab labels are 13.5 px on screen when they fit, regular weight, and never overflow their plates down to the minimum window', () => {
  const m = decl('.al-tab', 'font-size').match(/^min\(calc\(([\d.]+)px \/ var\(--s[^)]*\)\), ([\d.]+)px\)$/)
  assert.ok(m, 'font-size is min(screen size / scale, design cap)')
  const [screen, cap] = [parseFloat(m[1]), parseFloat(m[2])]
  assert.ok(screen >= 13)
  assert.ok(cap <= tabRect(0, false).h * 0.85, 'label fits the plate height')
  assert.equal(parseInt(decl('.al-tab', 'font-weight'), 10), 400) // Montserrat regular, never bold
  assert.equal(parseInt(decl('.al-tab[aria-pressed=true]', 'font-weight'), 10), 400)
  const spacing = parseFloat(decl('.al-tab', 'letter-spacing')) // em
  const MIN_SCALE = (200 - 34) * (937 / 935) / 937 // supported minimum window height 200 minus the bar
  for (const scale of [0.38, MIN_SCALE]) {
    const size = Math.min(screen / scale, cap) // design px
    // Conservative Montserrat 700 mixed-case estimate: 0.68 em per glyph plus tracking, 12 design px padding.
    for (const t of ALBUM.TABS) assert.ok(t.label.length * (0.68 + spacing) * size + 12 <= t.w, `${t.label} at scale ${scale}: ${t.label.length * (0.68 + spacing) * size + 12} vs ${t.w}`)
    if (scale === 0.38) assert.ok(Math.abs(size - screen / scale) < 1e-9, 'full 13.5 px at the default size')
  }
})

test('tab text uses the window-title grey (>= 3:1 on the plate) and is dimmer when disabled', () => {
  const plate = decl('.al-tab', 'background')
  const idle = decl('.al-tab', 'color'), on = decl('.al-tab[aria-pressed=true]', 'color'), off = decl('.al-tab:disabled', 'color')
  assert.equal(idle.toLowerCase(), '#737373') // same grey as the other windows' titles (RACK_TITLE.color)
  assert.equal(on.toLowerCase(), '#737373')
  assert.ok(contrast(idle, plate) >= 3, `idle ${contrast(idle, plate)}`)
  assert.ok(contrast(off, plate) < contrast(idle, plate))
})

test('the active tab differs by more than colour: lifted, with an accent bar', () => {
  assert.ok(css.includes('.al-tab[aria-pressed=true]::after'))
  assert.notEqual(tabRect(1, true).h, tabRect(1, false).h)
})

test('album minimize and close are CHROME_BTN_PX on screen and do not overlap', () => {
  for (const b of [ALBUM.MINIMIZE, ALBUM.CLOSE]) assert.ok(Math.abs(b.w * CHROME_SCALE - CHROME_BTN_PX) < 1e-9 && Math.abs(b.h * CHROME_SCALE - CHROME_BTN_PX) < 1e-9)
  assert.ok(ALBUM.MINIMIZE.x + ALBUM.MINIMIZE.w < ALBUM.CLOSE.x)
})

test('tab sounds: Cassette Box -> boxTab, J-Flap -> flapTab, Lyric -> lyricTab', () => {
  assert.deepEqual(ALBUM.TABS.map((t) => [t.id, t.sound]), [['cover', 'boxTab'], ['jflap', 'flapTab'], ['lyric', 'lyricTab']])
  for (const t of ALBUM.TABS) assert.ok(t.sound in SOUNDS)
})

test('AlbumView plays the tab sound only from the click of an enabled tab', () => {
  const view = readFileSync(new URL('../src/renderer/src/views/AlbumView.tsx', import.meta.url), 'utf8')
  assert.match(view, /mode !== t\.id\) playSound\(t\.sound\)/)
  assert.match(view, /playSound\('flapTab'\)/)
  assert.match(view, /disabled=\{t\.id === 'jflap' && !flap\?\.eligible\}/)
})
