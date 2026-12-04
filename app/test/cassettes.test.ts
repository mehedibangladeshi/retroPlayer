import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BASIC_DESIGNS, CUSTOM_DESIGNS, CASSETTE_DESIGNS, LABEL_COLOURS, isCassetteDesign, randomDesign, titleInk } from '../src/shared/cassettes.ts'
import { hexRgb, inkFor, luminance } from '../src/shared/ink.ts'

const basic = ['black', 'blue', 'cream', 'grey', 'pastel-green', 'red', 'white', 'yellow']
const custom = [
  'analogic', 'audio-king', 'audio-master', 'audio-red', 'audio-star', 'blue-bolt', 'geq', 'hero',
  'hissmate', 'junkman', 'low-fry-cassette', 'nagasaki-j', 'red-tape', 'red-velvet', 'sound-machine', 'tape-to-tape'
]

test('titleInk: printed ink is softer than pure black/white on every label, while remaining readable', () => {
  for (const design of CASSETTE_DESIGNS) {
    const colour = LABEL_COLOURS[design]
    assert.match(colour, /^#[0-9a-f]{6}$/i, design)
    const ink = titleInk(design)
    assert.match(ink, /^#[0-9a-f]{6}$/i, design)
    const labelLuminance = luminance(hexRgb(colour))
    const inkLuminance = luminance(hexRgb(ink))
    const contrast = (Math.max(labelLuminance, inkLuminance) + 0.05) / (Math.min(labelLuminance, inkLuminance) + 0.05)
    const oldLuminance = luminance(hexRgb(inkFor(hexRgb(colour))))
    const oldContrast = (Math.max(labelLuminance, oldLuminance) + 0.05) / (Math.min(labelLuminance, oldLuminance) + 0.05)
    assert.ok(contrast < oldContrast, `${design}: ${contrast} should be softer than ${oldContrast}`)
    assert.ok(contrast >= 3, `${design}: ${contrast} should remain readable`)
  }
})

test('titleInk: uses the original red when no design label colour is available', () => {
  assert.equal(titleInk(null), '#7f2a3c')
})

test('design catalogue includes the eight basic and sixteen custom designs in order', () => {
  assert.deepEqual(BASIC_DESIGNS, basic)
  assert.deepEqual(CUSTOM_DESIGNS, custom)
  assert.deepEqual(CASSETTE_DESIGNS, [...basic, ...custom])
})

test('isCassetteDesign accepts only known designs', () => {
  for (const d of [...basic, ...custom]) assert.ok(isCassetteDesign(d))
  for (const v of ['purple', '', null, 3, undefined]) assert.ok(!isCassetteDesign(v))
})

test('randomDesign is deterministic with an injected rand and stays in range', () => {
  assert.equal(randomDesign(() => 0), basic[0])
  assert.equal(randomDesign(() => 0.999999), basic.at(-1))
  assert.equal(randomDesign(() => 1), basic.at(-1))
  for (let i = 0; i < 1000; i++) assert.ok(basic.includes(randomDesign(() => i / 1000)))
  assert.ok(basic.includes(randomDesign()))
})
