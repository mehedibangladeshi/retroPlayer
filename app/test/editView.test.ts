import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const view = readFileSync(new URL('../src/renderer/src/views/EditView.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/renderer/src/views/EditView.css', import.meta.url), 'utf8')
const preview = readFileSync(new URL('../src/renderer/src/views/EditPreview.tsx', import.meta.url), 'utf8')
const previewCss = readFileSync(new URL('../src/renderer/src/views/EditPreview.css', import.meta.url), 'utf8')

test('edit dialog uses kind-driven sections for tabs, keyboard navigation and cassette fields', () => {
  assert.match(view, /sectionsFor\(state\)/)
  assert.match(view, /sections\.map\(\(item\)/)
  assert.match(view, /sections\.indexOf\(item\)/)
  assert.match(view, /sections\.includes\('cassette'\) && <section/)
  assert.match(view, /kind === 'mixtape' \? 'Name' : 'Title'/)
  assert.match(view, /className="ed-error" role="alert"/)
})

test('edit dialog uses shared dropdowns, design paging and title markup', () => {
  assert.doesNotMatch(view, /<select\b|\bcssError\b|\bCSS_MAX\b|styleError|type="checkbox"|form\.solid\b/)
  assert.doesNotMatch(view, /setStyle\(\{\s*css:|>CSS<|letter-spacing: 2px/)
  assert.equal((view.match(/<Dropdown\b/g) ?? []).length, 3)
  assert.match(view, /<DesignPager\b/)
  assert.match(view, /import \{ EditPreview \} from '\.\/EditPreview'/)
  assert.match(view, /<EditPreview cover=\{cover\} spineOffset=\{form\.spineOffset\} spineMode=\{form\.spineMode\} spineColor=\{form\.spineColor\} ink=\{form\.ink\} text=\{text\} spineStyle=\{form\.spineStyle\} design=\{form\.design\} \/>/)
  assert.match(preview, /<SpineTitle\s+text=\{text\}/)
  assert.match(view, /Tip:.*&lt;b&gt;.*&lt;i&gt;.*&lt;u&gt;.*&lt;span style=/)
  assert.match(view, /maxLength=\{200\}/)
})

test('preview reuses the rack spine structure, geometry and text styles', () => {
  assert.match(preview, /import ['"]\.\/RackView\.css['"]/)
  assert.match(view, /STRIP_W = COVER \* SPINE_ASPECT/)
  assert.doesNotMatch(view, /STRIP_W \* 1\.4/)
  assert.match(preview, /SPINE_WIDTH = SPINE_HEIGHT \* SPINE_ASPECT/)
  assert.match(preview, /STRIP_WIDTH = COVER \* SPINE_ASPECT/)
  assert.doesNotMatch(preview, /(?:SPINE_WIDTH|STRIP_WIDTH) \* 1\.4/)
  assert.match(preview, /className="ep-figure ep-spine-figure rk"/)
  assert.match(preview, /className="ep-spine rk-spine"/)
  assert.match(preview, /className="ep-spine-text rk-spine-text" style=\{spineTextStyle\(spineStyle, ink\)\}/)
  assert.match(preview, /width: SPINE_WIDTH, height: SPINE_HEIGHT, \['--sw' as string\]: `\$\{SPINE_WIDTH\}px`/)
  assert.doesNotMatch(css + previewCss, /\.(?:ed|ep)-spine span|font-size: calc\(13px/)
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
  assert.match(preview, /const \{ bg, ink \} = previewColors\(props, !!cover\)/)
  assert.match(preview, /const spineBg = spineMode === 'solid' \|\| !cover\s*\? bg\s*: `url\("\$\{cover\}"\) \$\{backgroundPosition\(spineOffset\)\} \/ auto 100% no-repeat`/)
  assert.match(preview, /background: spineBg, color: ink/)
  assert.doesNotMatch(view + preview, /(?:form|props)\.ink \?\? '#f4f4f0'/)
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
