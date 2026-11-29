import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('Album lock: body drag surface cannot be inherited by later artwork over controls', () => {
  const css = readFileSync(new URL('../src/renderer/src/views/AlbumView.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const dragRules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector, body]) => selector.includes('.locked') && /app-region\s*:\s*drag\b/.test(body))
  assert.equal(dragRules.length, 1, 'one locked body surface')
  assert.equal(dragRules[0][1].trim(), '.al-stage.locked .al-body::before', 'use a childless surface before the controls; a draggable ancestor leaks drag into later artwork')
  assert.match(dragRules[0][2], /inset\s*:\s*0\s*;/, 'cover the empty body')
  assert.match(dragRules[0][2], /content\s*:\s*['"]{2}\s*;/, 'generate the surface without children')
})
