import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../src/renderer/src/views/power/PowerKnob.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/renderer/src/views/power/PowerKnob.css', import.meta.url), 'utf8')

test('pointer use prevents knob focus so a later Space cannot reveal its focus ring', () => {
  const pointerDown = source.slice(source.indexOf('onPointerDown='), source.indexOf('onPointerMove='))
  // Execute the actual handler without mounting React or loading asset imports.
  const handler = pointerDown.slice('onPointerDown={'.length).trim().slice(0, -1)
  const calls: string[] = []
  const down = runInNewContext(`(${handler})`, {
    optionsKnown: true, pending: null, shown: 0.5, scale: 1,
    drag: { current: null }, pointerAngle: () => null
  })
  down({
    button: 0, pointerId: 1, clientX: 50, clientY: 50,
    preventDefault: () => calls.push('prevent focus'),
    stopPropagation: () => calls.push('stop propagation'),
    currentTarget: {
      blur: () => calls.push('clear focus'),
      setPointerCapture: () => calls.push('capture pointer'),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 })
    }
  })
  assert.deepEqual(calls, ['prevent focus', 'clear focus', 'capture pointer'])
})

test('knob keeps keyboard focus indication and lets Space reach global playback shortcuts', () => {
  assert.match(css, /\.pk-hit:focus-visible\s*\{[^}]*box-shadow:/)
  assert.doesNotMatch(css, /\.pk-hit:focus\s*\{/)
  const keyDown = source.slice(source.indexOf('onKeyDown='))
  const handler = keyDown.slice('onKeyDown={'.length, keyDown.indexOf('}} />') + 1)
  const calls: (string | number)[] = []
  const down = runInNewContext(`(${handler})`, { step: (dir: number) => calls.push(dir) })
  const event = (key: string) => ({ key, preventDefault: () => calls.push('prevent default'), stopPropagation: () => calls.push('stop propagation') })
  down(event(' '))
  assert.deepEqual(calls, [], 'Space bubbles to the global play/pause handler')
  down(event('ArrowRight'))
  assert.deepEqual(calls, ['prevent default', 'stop propagation', 1])
})
