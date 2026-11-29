import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BASIC_DESIGNS, CUSTOM_DESIGNS, CASSETTE_DESIGNS, LABEL_COLOURS, isCassetteDesign, randomDesign, titleInk } from '../src/shared/cassettes.ts'
import { hexRgb, luminance } from '../src/shared/ink.ts'

const basic = ['black', 'blue', 'cream', 'grey', 'pastel-green', 'red', 'white', 'yellow']
const custom = [
  'analogic', 'audio-king', 'audio-master', 'audio-red', 'audio-star', 'blue-bolt', 'geq', 'hero',
  'hissmate', 'junkman', 'low-fry-cassette', 'nagasaki-j', 'red-tape', 'red-velvet', 'sound-machine', 'tape-to-tape'
]

test('titleInk: every design has a sampled label colour and at least 4.5 WCAG contrast', () => {
  for (const design of CASSETTE_DESIGNS) {
    const colour = LABEL_COLOURS[design]
    assert.match(colour, /^#[0-9a-f]{6}$/i, design)
    const ink = titleInk(design)
    assert.ok(ink === '#000000' || ink === '#ffffff', design)
    const labelLuminance = luminance(hexRgb(colour))
    const inkLuminance = luminance(hexRgb(ink))
    const contrast = (Math.max(labelLuminance, inkLuminance) + 0.05) / (Math.min(labelLuminance, inkLuminance) + 0.05)
    assert.ok(contrast >= 4.5, `${design}: ${contrast}`)
    assert.equal(ink, 1.05 / (labelLuminance + 0.05) > (labelLuminance + 0.05) / 0.05 ? '#ffffff' : '#000000', design)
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
