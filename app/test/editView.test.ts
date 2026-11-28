import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const view = readFileSync(new URL('../src/renderer/src/views/EditView.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/renderer/src/views/EditView.css', import.meta.url), 'utf8')

test('edit dialog uses shared dropdowns, design paging and title markup', () => {
  assert.doesNotMatch(view, /<select\b|\bcssError\b|\bCSS_MAX\b|styleError|type="checkbox"|form\.solid\b/)
  assert.doesNotMatch(view, /setStyle\(\{\s*css:|>CSS<|letter-spacing: 2px/)
  assert.equal((view.match(/<Dropdown\b/g) ?? []).length, 3)
  assert.match(view, /<DesignPager\b/)
  assert.match(view, /<SpineTitle\s+text=\{text\}/)
  assert.match(view, /Tip:.*&lt;b&gt;.*&lt;i&gt;.*&lt;u&gt;.*&lt;span style=/)
  assert.match(view, /maxLength=\{200\}/)
})

test('preview reuses the rack spine structure, geometry and text styles', () => {
  assert.match(view, /import ['"]\.\/RackView\.css['"]/)
  assert.match(view, /STRIP_W = COVER \* SPINE_ASPECT/)
  assert.doesNotMatch(view, /STRIP_W \* 1\.4/)
  assert.match(view, /className="rk-spine"/)
  assert.match(view, /className="rk-spine-text" style=\{spineTextStyle\(form\.spineStyle, ink\)\}/)
  assert.match(view, /\['--sw' as string\]: `\$\{STRIP_W\}px`/)
  assert.doesNotMatch(css, /\.ed-spine span|font-size: calc\(13px/)
})

test('Border uses a compact width dropdown and conditional atomic colour controls', () => {
  assert.match(view, /className="ed-row ed-colour-row ed-border-row" role="group" aria-label="Border"/)
  assert.match(view, /<Dropdown label="Border" value=\{form\.spineStyle\?\.border\?\.width \?\? 'none'\}/)
  for (const label of ['None', 'Thin', 'Medium', 'Thick']) assert.ok(view.includes(`label: '${label}'`))
  assert.match(view, /pickBorderWidth\(f, width\)/)
  assert.match(view, /form\.spineStyle\?\.border &&/)
  assert.match(view, /pickBorderColor\(f, null\).*?>Auto</)
  assert.match(view, /pickBorderColor\(f, borderSeed\).*?>Custom</)
  assert.match(view, /<Swatch label="Pick border colour" value=\{borderSeed\} onChange=\{\(v\) => setForm\(\(f\) => f \? pickBorderColor\(f, v\) : f\)\}/)
  assert.match(view, /className="ed-hex">\{borderSeed\}/)
  const rack = readFileSync(new URL('../src/renderer/src/views/RackView.tsx', import.meta.url), 'utf8')
  assert.match(rack, /spineTextStyle\(s\.style, s\.ink\)/)
})

test('preview applies shared colours to the displayed title and preserves the cover background', () => {
  assert.match(view, /previewColors\(\{ \.\.\.form, text \}, !!cover\)/)
  assert.match(view, /const spineBg = form\.spineMode === 'solid' \|\| !cover \? bg : `url\(/)
  assert.match(view, /background: spineBg, color: ink/)
  assert.doesNotMatch(view, /form\.ink \?\? '#f4f4f0'/)
})

test('colour picking updates mode and value together; Save awaits success before closing', () => {
  assert.match(view, /Spine colour/)
  assert.match(view, /Font colour/)
  assert.match(view, /setForm\(\(f\) => f \? pickSpineColor\(f, v\) : f\)/)
  assert.match(view, /setForm\(\(f\) => f \? pickInk\(f, v\) : f\)/)
  assert.doesNotMatch(view, /setForm\((?:\{|initialForm\(|resetForm\(|pickCover\()/)
  assert.match(view, /await window\.retro\.saveAlbumEdit\(toSave\(state, form\)\); window\.retro\.closeAlbumEdit\(\)/)
  assert.match(view, /aria-label=\{label\}/)
})

test('edit dialog keeps its existing drag region count and gives the heading space', () => {
  // Baseline measured with git show HEAD:app/src/renderer/src/views/EditView.css.
  // Keep source checks independent of child-process permissions in the test runner.
  const previousCount = 1
  const count = (source: string): number => (source.match(/-webkit-app-region\s*:/g) ?? []).length
  assert.equal(count(css), previousCount)
  assert.match(view, /<div className="ed-titlebar" \/>/)
  const heading = css.match(/\.ed-title\s*\{([^}]*)\}/)?.[1] ?? ''
  assert.match(heading, /top:\s*(?:1[4-9]|[2-9]\d)px/)
  assert.match(heading, /font-size:\s*2[0-2]px/)
  assert.match(heading, /font-weight:\s*700/)
})
