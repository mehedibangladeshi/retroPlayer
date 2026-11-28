import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseTitleMarkup, plainTitle } from '../src/shared/titleMarkup.ts'
import type { TitleNode } from '../src/shared/titleMarkup.ts'

test('plain text stays literal, including entities and long titles', () => {
  for (const text of ['Hello &amp; goodbye', '1 < 2', 'x'.repeat(500)]) {
    assert.deepEqual(parseTitleMarkup(text), [{ text }])
  }
  assert.deepEqual(parseTitleMarkup(''), [])
})

test('recognises case-insensitive emphasis and nested tags', () => {
  assert.deepEqual(parseTitleMarkup('<B>bold</b><i>italic</I><u>under</u>'), [
    { tag: 'b', children: [{ text: 'bold' }] },
    { tag: 'i', children: [{ text: 'italic' }] },
    { tag: 'u', children: [{ text: 'under' }] }
  ])
  assert.deepEqual(parseTitleMarkup('<b>a<i>b</i>c</b>'), [
    { tag: 'b', children: [{ text: 'a' }, { tag: 'i', children: [{ text: 'b' }] }, { text: 'c' }] }
  ])
})

test('sanitises inline styles and camelCases allowed properties', () => {
  assert.deepEqual(parseTitleMarkup('<span style="color:#f00; text-shadow: 1px 1px red; -webkit-text-stroke: 1px blue">red</span>'), [
    { tag: 'span', style: { color: '#f00', textShadow: '1px 1px red', WebkitTextStroke: '1px blue' }, children: [{ text: 'red' }] }
  ])
  assert.deepEqual(parseTitleMarkup("<SPAN STYLE='COLOR: RED'>x</SPAN>"), [
    { tag: 'span', style: { color: 'red' }, children: [{ text: 'x' }] }
  ])
  for (const css of ['position:fixed', 'color:red; background:url(x)', 'color: <red>', '']) {
    assert.deepEqual(parseTitleMarkup(`<span style="${css}">safe</span>`), [
      { tag: 'span', children: [{ text: 'safe' }] }
    ])
  }
})

test('unknown tags, attributes, and malformed markup remain literal', () => {
  for (const text of [
    '<script>alert(1)</script>', '<img onerror="boom">', '<b onclick="boom">x</b>',
    '<span style="color:red" id="x">x</span>', '<span style=color:red>x</span>',
    '<b', '</i>', '<b>unclosed', '<b/>', '<br onclick="boom">', '<span style="unterminated>x',
    '<span style="color:red" style="color:blue">x</span>', '< b>x</ b>'
  ]) assert.deepEqual(parseTitleMarkup(text), [{ text }], text)
  assert.deepEqual(parseTitleMarkup('<b>x</i></b>'), [{ tag: 'b', children: [{ text: 'x</i>' }] }])
})

test('br produces data nodes', () => {
  assert.deepEqual(parseTitleMarkup('a<br>b<BR/>c<br />d'), [
    { text: 'a' }, { br: true }, { text: 'b' }, { br: true }, { text: 'c' }, { br: true }, { text: 'd' }
  ])
})

test('nesting beyond eight stays literal and does not close outer nodes', () => {
  let expected: TitleNode[] = [{ text: '<b>x</b>' }]
  for (let i = 0; i < 8; i++) expected = [{ tag: 'b', children: expected }]
  assert.deepEqual(parseTitleMarkup('<b>'.repeat(9) + 'x' + '</b>'.repeat(9)), expected)
})

test('plainTitle removes parsed tags, replaces breaks with spaces, and collapses whitespace', () => {
  assert.equal(plainTitle('  <b>Hello</b>\n<i>world</i><br> again  '), 'Hello world again')
  assert.equal(plainTitle('<script>x</script><img src="x"> &amp; 1 < 2'), '<script>x</script><img src="x"> &amp; 1 < 2')
  assert.equal(plainTitle('<b>unclosed'), '<b>unclosed')
  assert.equal(plainTitle(''), '')
})

test('plainTitle preserves literal unknown, multiline, and overflow markup', () => {
  assert.equal(plainTitle('<script>x</script>'), '<script>x</script>')
  assert.equal(plainTitle('a<b\n>b'), 'a<b >b')
  for (const depth of [9, 10, 20]) {
    const text = '<b>'.repeat(depth) + 'a<br>b' + '</b>'.repeat(depth)
    assert.equal(plainTitle(text), '<b>'.repeat(depth - 8) + 'a<br>b' + '</b>'.repeat(depth - 8))
  }
})

function renderedText(nodes: TitleNode[]): string {
  return nodes.map(node => 'text' in node ? node.text : 'br' in node ? ' ' : renderedText(node.children)).join('')
}

test('plainTitle matches rendered text for mixed inputs', () => {
  const pieces = ['a', ' \n\t', '<b>', '</b>', '<i>', '</i>', '<br>', '<script>x</script>',
    'a<b\n>b', '<span style="color:red">', '</span>', '&amp;', '<b>unclosed', '😺']
  let seed = 37
  for (let i = 0; i < 500; i++) {
    let text = ''
    for (let j = 0; j < 30; j++) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      text += pieces[seed % pieces.length]
    }
    assert.equal(plainTitle(text), renderedText(parseTitleMarkup(text)).replace(/\s+/g, ' ').trim(), text)
  }
})

test('fuzz-ish malformed and deep strings never throw', () => {
  const pieces = ['<', '>', '"', "'", '<b>', '</span>', '<br>', '\0', '&lt;', '<span style="', '😺']
  let seed = 19
  for (let i = 0; i < 500; i++) {
    let text = ''
    for (let j = 0; j < 30; j++) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      text += pieces[seed % pieces.length]
    }
    assert.doesNotThrow(() => parseTitleMarkup(text))
    assert.doesNotThrow(() => plainTitle(text))
  }
  const deep = '<b>'.repeat(10000) + 'x' + '</b>'.repeat(10000)
  assert.doesNotThrow(() => parseTitleMarkup(deep))
  assert.equal(plainTitle(deep), '<b>'.repeat(9992) + 'x' + '</b>'.repeat(9992))
})
