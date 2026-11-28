import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { SpineStyle } from '../src/shared/spineStyle.ts'
import { CSS_MAX, SPINE_SIZE_SCALE, parseSpineStyle, sanitizeCss, spineTextStyle } from '../src/shared/spineStyle.ts'

const ALLOWED = [
  'letterSpacing', 'wordSpacing', 'lineHeight', 'textShadow', 'textTransform', 'textDecorationColor',
  'textDecorationStyle', 'textDecorationThickness', 'textUnderlineOffset', 'color', 'opacity', 'fontFamily',
  'fontVariant', 'fontStretch', 'fontSynthesis', 'WebkitTextStroke', 'WebkitTextStrokeColor', 'WebkitTextStrokeWidth',
  'filter', 'fontWeight', 'fontStyle', 'textDecoration', 'textAlign', '--spine-scale', 'paintOrder'
]

test('parseSpineStyle keeps valid borders and drops invalid widths or colours', () => {
  for (const width of ['thin', 'medium', 'thick']) {
    assert.deepEqual(parseSpineStyle({ border: { width } }), { border: { width } })
    assert.deepEqual(parseSpineStyle({ border: { width, color: '#aBcD12' } }), { border: { width, color: '#aBcD12' } })
  }
  for (const width of [undefined, 'wide', '__proto__', 1]) {
    assert.equal(parseSpineStyle({ border: { width, color: '#ffffff' } }), undefined)
  }
  for (const color of [null, 1, 'red', '#gggggg', '#12345', 'url(x)']) {
    assert.deepEqual(parseSpineStyle({ border: { width: 'thin', color } }), { border: { width: 'thin' } })
  }
  for (const border of [null, true, [], Object.create({ width: 'thin' })]) {
    assert.equal(parseSpineStyle({ border }), undefined)
  }
  const getter = Object.defineProperty({ width: 'thin' }, 'color', { get() { throw Error('boom') } })
  assert.deepEqual(parseSpineStyle({ border: getter }), { border: { width: 'thin' } })
})

test('spineTextStyle maps border widths to em strokes painted behind the fill', () => {
  for (const [width, em] of [['thin', 0.06], ['medium', 0.12], ['thick', 0.2]] as const) {
    const s = spineTextStyle({ border: { width, color: '#aBcD12' } })
    assert.equal(s.WebkitTextStroke, `${em}em #aBcD12`)
    assert.equal(s.paintOrder, 'stroke fill')
  }
})

test('spineTextStyle Auto border contrasts with ink and defaults to light ink', () => {
  const style = { border: { width: 'thin' } } as const
  for (const ink of ['#ffffff', '#f4f4f0', undefined, 'invalid', '#12345']) {
    assert.equal(spineTextStyle(style, ink).WebkitTextStroke, '0.06em #000000')
  }
  for (const ink of ['#000000', '#123456']) {
    assert.equal(spineTextStyle(style, ink).WebkitTextStroke, '0.06em #ffffff')
  }
  assert.equal(spineTextStyle({ border: { width: 'thin', color: '#aBcD12' } }, '#ffffff').WebkitTextStroke, '0.06em #aBcD12')
  const plain = spineTextStyle({}, '#000000')
  assert.equal(Object.hasOwn(plain, 'WebkitTextStroke'), false)
  assert.equal(Object.hasOwn(plain, 'paintOrder'), false)
})

test('spineTextStyle defaults to centre, medium, weight 300, no decoration', () => {
  const want = { fontWeight: 300, fontStyle: 'normal', textDecoration: 'none', textAlign: 'center', '--spine-scale': 1 }
  assert.deepEqual(spineTextStyle(), want)
  assert.deepEqual(spineTextStyle({}), want)
})

test('spineTextStyle maps each flag and enum', () => {
  const s = spineTextStyle({ bold: true, italic: true, underline: true, align: 'end', size: 'large' })
  assert.equal(s.fontWeight, 700)
  assert.equal(s.fontStyle, 'italic')
  assert.equal(s.textDecoration, 'underline')
  assert.equal(s.textAlign, 'end')
  assert.equal(s['--spine-scale'], SPINE_SIZE_SCALE.large)
  assert.equal(spineTextStyle({ align: 'start' }).textAlign, 'start')
  assert.equal(spineTextStyle({ size: 'small' })['--spine-scale'], 0.75)
})

test('spineTextStyle adds sanitised css as camelCase keys and re-checks stored css', () => {
  const s = spineTextStyle({ css: 'Letter-Spacing: 2px; -webkit-text-stroke: 1px red' })
  assert.equal(s.letterSpacing, '2px')
  assert.equal(s.WebkitTextStroke, '1px red')
  const bad = spineTextStyle({ css: 'color: red; position: fixed' })
  assert.equal(bad.color, undefined)
  assert.equal(bad.position, undefined)
})

test('parseSpineStyle keeps valid keys only', () => {
  assert.deepEqual(parseSpineStyle({ bold: true, italic: false, underline: true, align: 'start', size: 'small', css: 'color: red' }),
    { bold: true, italic: false, underline: true, align: 'start', size: 'small', css: 'color: red' })
  assert.deepEqual(parseSpineStyle({ bold: true, extra: 1, position: 'fixed' }), { bold: true })
  assert.deepEqual(parseSpineStyle({ bold: 'yes', italic: 1, align: 'left', size: 'huge', css: 5, underline: true }), { underline: true })
  assert.deepEqual(parseSpineStyle({ css: 'COLOR:  Red ;' }), { css: 'color: red' })
})

test('parseSpineStyle returns undefined when nothing survives or input is not a plain object', () => {
  for (const v of [undefined, null, 1, 'x', [], [true], {}, { css: '' }, { css: '   ' }, { css: 'position: fixed' }, new Date(), { foo: 1 }]) {
    assert.equal(parseSpineStyle(v), undefined)
  }
})

test('parseSpineStyle ignores prototype keys', () => {
  assert.equal(parseSpineStyle(JSON.parse('{"__proto__": {"bold": true}}')), undefined)
  assert.equal(parseSpineStyle({ constructor: { bold: true } }), undefined)
  const inherited = Object.create({ bold: true })
  assert.equal(parseSpineStyle(inherited), undefined)
  assert.deepEqual(parseSpineStyle(JSON.parse('{"__proto__": {"x": 1}, "italic": true}')), { italic: true })
  assert.equal(({} as Record<string, unknown>).bold, undefined)
})

test('sanitizeCss: empty is valid and means none', () => {
  assert.equal(sanitizeCss(''), '')
  assert.equal(sanitizeCss('   '), '')
})

test('sanitizeCss normalises allowed declarations', () => {
  assert.equal(sanitizeCss('color: red'), 'color: red')
  assert.equal(sanitizeCss('  COLOR :   #FF0000 ;  Letter-Spacing:2px;; '), 'color: #ff0000; letter-spacing: 2px')
  assert.equal(sanitizeCss("font-family: 'Courier New', monospace; text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.5)"),
    "font-family: 'courier new', monospace; text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.5)")
  assert.equal(sanitizeCss('filter: blur(1px) drop-shadow(0 0 2px hsl(0, 0%, 0%))'), 'filter: blur(1px) drop-shadow(0 0 2px hsl(0, 0%, 0%))')
})

test('sanitizeCss caps length at CSS_MAX', () => {
  assert.equal(CSS_MAX, 300)
  const decl = (n: number) => 'color: ' + 'red'.padEnd(n - 'color: '.length, ' ')
  // pad with a valid long value instead of trailing spaces so length is exact
  const exact = (n: number) => 'opacity: 1;' + ' '.repeat(n - 'opacity: 1;'.length)
  assert.equal(exact(299).length, 299)
  assert.equal(sanitizeCss(exact(299)), 'opacity: 1')
  assert.equal(sanitizeCss(exact(300)), 'opacity: 1')
  assert.equal(sanitizeCss(exact(301)), null)
  assert.equal(decl(301).length, 301)
  assert.equal(sanitizeCss(decl(301)), null)
})

test('sanitizeCss rejects hostile input', () => {
  const attacks = [
    'url(http://x)', 'URL( x )', 'color: url(http://x)', 'color: URL( x )', 'color: u\\72l(x)', "@import 'x'",
    "color: red; @import 'x'", 'color: expression(alert(1))', 'color: javascript:alert(1)', '</style><script>',
    'color: </style><script>', 'color: red; } body { display:none', 'position: fixed', '-webkit-app-region: drag',
    'behavior: url(x)', 'background: url(x)', 'content: "x"', 'color: var(--x)', 'var(--x)', 'color: red /* x */',
    'color: red\n; position: fixed', 'color:\tred', 'color: red\0', 'col\nor: red', 'colo\\72: red', 'color: ｕrl(x)',
    'color: ur\\6c(x)', 'color: image-set("x" 1x)', 'color: env(x)', 'color: attr(x)', '--x: red', 'display: none',
    'transform: scale(9)', 'z-index: 9', 'pointer-events: none', 'writing-mode: vertical-rl', 'color: red; width: 9px',
    'color', 'color:', ': red', 'color: red !important', 'filter: url(#x)', 'color: red; color', 'color: red}',
    'color: rgb(0 0 0) foo(1)', 'color:  red'
  ]
  for (const a of attacks) assert.equal(sanitizeCss(a), null, a)
})

test('sanitizeCss accepts bounded visual values', () => {
  const ok = [
    'line-height: 1.5', 'line-height: 0.5', 'line-height: 3', 'line-height: 3em', 'line-height: 48px', 'line-height: normal',
    'letter-spacing: -2px', 'letter-spacing: 20px', 'letter-spacing: 1.25em', 'letter-spacing: 0', 'word-spacing: normal',
    'text-underline-offset: 3px', 'text-decoration-thickness: 2px', '-webkit-text-stroke-width: 1px',
    '-webkit-text-stroke: 1px #fff', 'text-shadow: 1px 1px 2px black, 0 0 1px red, 2px 2px #fff', 'text-shadow: none',
    'filter: brightness(150%) contrast(2)', 'filter: blur(20px)', 'filter: drop-shadow(1px 1px 2px rgba(0, 0, 0, 0.5))',
    'opacity: .5', 'opacity: 1', 'opacity: 0', 'font-stretch: 150%', 'font-stretch: condensed', 'text-transform: uppercase',
    'color: rgb(10, 20, 30)', 'color: #abc', 'text-decoration-color: hsla(0, 0%, 50%, 0.5)'
  ]
  for (const c of ok) assert.notEqual(sanitizeCss(c), null, c)
})

test('sanitizeCss rejects unbounded or odd visual values', () => {
  const bad = [
    'line-height: 999999px', 'filter: blur(999999px)', 'text-shadow: 0 0 999999px black', 'letter-spacing: 21px',
    'letter-spacing: 2em', 'letter-spacing: 1e9px', 'letter-spacing: 1e9', 'letter-spacing: 10', 'letter-spacing: 00000000001px',
    'letter-spacing: 1.00000001px', 'letter-spacing: 1vw', 'word-spacing: 1234567px', 'line-height: 4', 'line-height: 0.4',
    'line-height: 49px', 'line-height: 4em', 'line-height: -1px', 'opacity: 2', 'opacity: -0.1', 'opacity: 50%',
    'filter: brightness(4)', 'filter: contrast(301%)', 'filter: blur(-1px)', 'filter: blur(1px) blur(1px) blur(1px)',
    'filter: drop-shadow(0 0 21px red)', 'filter: grayscale(1)', 'filter: blur(1px', 'filter: blur(1px))',
    'text-shadow: 1px 1px red, 1px 1px red, 1px 1px red, 1px 1px red', 'text-shadow: 21px 0 red', 'text-shadow: 1px red',
    'text-shadow: 0 0 -1px red', 'text-decoration-thickness: -1px', '-webkit-text-stroke-width: 21px',
    '-webkit-text-stroke: 30px red', 'font-stretch: 900%', 'color: rgb(1, 2)', 'color: rgb(1, 2, 3) red',
    'color: rgb(1, 2, 3) (', 'font-family: blur(1px)'
  ]
  for (const c of bad) assert.equal(sanitizeCss(c), null, c)
})

test('parseSpineStyle never throws on hostile objects', () => {
  const getter = Object.defineProperty({}, 'css', { get() { throw Error('boom') }, enumerable: true })
  assert.equal(parseSpineStyle(getter), undefined)
  const quiet = Object.defineProperty({ italic: true }, 'bold', { get: () => true, enumerable: true })
  assert.deepEqual(parseSpineStyle(quiet), { italic: true })
  const proxy = new Proxy({}, { getPrototypeOf() { throw Error('boom') } })
  assert.equal(parseSpineStyle(proxy), undefined)
  const proxy2 = new Proxy({ bold: true }, { getOwnPropertyDescriptor() { throw Error('boom') } })
  assert.equal(parseSpineStyle(proxy2), undefined)
})

test('spineTextStyle validates align and size on direct calls', () => {
  const s = spineTextStyle({ align: 'match-parent', size: '__proto__' } as unknown as SpineStyle)
  assert.equal(s.textAlign, 'center')
  assert.equal(s['--spine-scale'], 1)
  assert.equal(spineTextStyle({ size: 'toString' } as unknown as SpineStyle)['--spine-scale'], 1)
  assert.equal(spineTextStyle({ bold: 'yes', italic: 1 } as unknown as SpineStyle).fontWeight, 300)
})

test('spineTextStyle reads each field once and never throws', () => {
  const flip = { n: 0, m: 0, get align() { return this.n++ ? 'match-parent' : 'start' }, get size() { return this.m++ ? '__proto__' : 'large' } }
  const s = spineTextStyle(flip as unknown as SpineStyle)
  assert.ok(['start', 'center', 'end'].includes(s.textAlign as string))
  assert.equal(typeof s['--spine-scale'], 'number')
  const boom = { get bold() { throw Error('boom') } }
  assert.equal(spineTextStyle(boom as unknown as SpineStyle).fontWeight, 300)
  const proxy = new Proxy({}, { get() { throw Error('boom') }, getPrototypeOf() { throw Error('boom') } })
  assert.equal(spineTextStyle(proxy as SpineStyle).textAlign, 'center')
  const css = 'color: red; filter: blur(1px) drop-shadow(0 0 2px hsl(0, 0%, 0%))'
  assert.equal(sanitizeCss(sanitizeCss(css) ?? ''), sanitizeCss(css))
})

test('spineTextStyle never emits keys outside the allowlist', () => {
  const inputs: unknown[] = [
    { css: 'color: red; opacity: 0.5; filter: blur(1px)' }, { css: 'position: fixed' }, { css: 'url(x)' },
    { bold: true, css: '-webkit-text-stroke-width: 1px; font-synthesis: none; text-underline-offset: 2px' },
    JSON.parse('{"__proto__": {"css": "position: fixed"}, "css": "color: blue"}'), { css: 'font-weight: 900' }
  ]
  for (const v of inputs) {
    for (const k of Object.keys(spineTextStyle(parseSpineStyle(v)))) assert.ok(ALLOWED.includes(k), k)
  }
})
