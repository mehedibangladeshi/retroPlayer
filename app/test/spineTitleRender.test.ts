import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseTitleMarkup } from '../src/shared/titleMarkup.ts'
import { titleElementSpec } from '../src/renderer/src/views/spineTitleRender.ts'

test('title element specs preserve nested emphasis, styles, breaks, and text', () => {
  assert.deepEqual(titleElementSpec(parseTitleMarkup('A<b>B<i>I</i><u>U</u></b><br><span style="color:red">S</span>')), [
    'A',
    { type: 'b', props: { style: undefined }, children: [
      'B',
      { type: 'i', props: { style: undefined }, children: ['I'] },
      { type: 'u', props: { style: undefined }, children: ['U'] }
    ] },
    { type: 'br', props: {}, children: [] },
    { type: 'span', props: { style: { color: 'red' } }, children: ['S'] }
  ])
  assert.deepEqual(titleElementSpec([]), [])
})

test('specs use only whitelisted tags and style props, leaving hostile markup as text', () => {
  const literal = '<script>alert(1)</script><img onerror="boom"> &amp;'
  const nodes = parseTitleMarkup(`<b><i><u><span style="color:blue">${literal}</span></u></i></b><br>`)
  // Extra node properties must never become element props.
  Object.assign(nodes[0], { onClick: 'boom', id: 'injected', dangerouslySetInnerHTML: { __html: literal } })
  const specs = titleElementSpec(nodes)
  function check(items: ReturnType<typeof titleElementSpec>): void {
    for (const item of items) {
      if (typeof item === 'string') {
        assert.equal(item, literal)
        continue
      }
      assert.ok(['b', 'i', 'u', 'span', 'br'].includes(item.type))
      assert.ok(Object.keys(item.props).every(key => key === 'style'))
      check(item.children)
    }
  }
  check(specs)
  assert.deepEqual(titleElementSpec(parseTitleMarkup(literal)), [literal])
})
