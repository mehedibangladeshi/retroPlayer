import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sweepImages } from '../src/main/sweepImages.ts'
// Match the bundler's extensionless import of the shared docking geometry.
registerHooks({ resolve(specifier, context, nextResolve) {
  if (context.parentURL?.endsWith('/main/jFlap.ts') && specifier === './dock') return nextResolve('./dock.ts', context)
  return nextResolve(specifier, context)
} })
const { flapSession, albumTab } = await import('../src/main/jFlap.ts')

test('flap toggle is independent of exclusive cover/lyric selection and requires rack membership', () => {
  const flap = flapSession()
  flap.target('/a', false)
  flap.toggle()
  assert.equal(flap.state().open, false)
  flap.target('/a', true)
  flap.toggle()
  assert.equal(flap.state().open, true)
  assert.equal(albumTab('cover', 'lyric'), 'lyric')
  assert.equal(albumTab('lyric', 'jflap'), 'lyric')
  assert.equal(albumTab('lyric', 'cover'), 'cover')
  assert.equal(flap.state().open, true)
  flap.toggle()
  assert.equal(flap.state().open, false)
})

test('retarget, loss of eligibility and folding discard drafts and invalidate stale replies', () => {
  const flap = flapSession()
  flap.target('/a', true)
  flap.toggle()
  const revision = flap.state().revision
  assert.equal(flap.begin('text', revision), true)
  flap.target('/b', true)
  assert.equal(flap.state().open, true)
  assert.equal(flap.state().draft, null)
  assert.equal(flap.begin('image', revision), false)
  flap.begin('text', flap.state().revision)
  flap.fold()
  assert.equal(flap.state().draft, null)
  assert.equal(flap.state().open, false)
  flap.toggle()
  flap.target('/b', false)
  assert.equal(flap.state().open, false)
  assert.equal(flap.state().draft, null)
})

test('empty page fits three stable squares to the album display with a flush hinge and fixed chrome', async () => {
  const { flapBounds } = await import('../src/main/jFlap.ts')
  const album = { x: 10, y: 20, width: 937, height: 909 }
  const area = { x: 0, y: 0, width: 3400, height: 1200 }
  const one = flapBounds(album, area)
  assert.ok(one)
  assert.equal(one.x, 947)
  assert.equal(one.y + 34, 20 + 34 + 70) // glass top: album y + fixed bar + (FRAME_TOP - bar) = 70 design px at scale 1
  assert.equal(one.width, 794 + 6)
  assert.equal(one.height, 794 + 26 + 6) // page + bar + two 3px borders
  const small = flapBounds(album, { ...area, width: 1600 })!
  assert.equal(small.width, 216 + 6) // page sized so three pages (shared 2px borders) plus two 3px borders fit in 653 DIP
  assert.equal(small.height, 216 + 26 + 6)
  assert.equal(flapBounds(album, { ...area, width: 947 }), null)
})

test('normal group nudge makes room for the preferred three-page spread before shrinking pages', async () => {
  const { flapGroupNudge } = await import('../src/main/jFlap.ts')
  const album = { x: 600, y: 100, width: 400, height: 408 }
  const group = [album]
  const area = { x: 0, y: 0, width: 1600, height: 1000 }
  assert.deepEqual(flapGroupNudge(group, album, area), { dx: -421, dy: 0 })
  // A group that cannot fit the preferred spread is kept intact; page fitting then shrinks only pages.
  assert.deepEqual(flapGroupNudge([{ x: 0, y: 100, width: 1000, height: 600 }, album], album, area), { dx: 0, dy: 0 })
})

test('text saves authorize session target and revision, preserve customization and compact pages', async () => {
  const { saveFlapText } = await import('../src/main/jFlap.ts')
  const f = { sort: 'recent' as const, entries: [{ dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1, custom: { ink: '#000000', text: 'spine' } }] }
  const flap = flapSession()
  flap.target('/a', true); flap.toggle()
  const request = { dir: '/a', revision: flap.state().revision, index: 0, page: { type: 'text', title: 'One' } }
  assert.throws(() => saveFlapText(f, flap.state(), false, request))
  assert.throws(() => saveFlapText(f, flap.state(), true, { ...request, dir: '/b' }))
  assert.throws(() => saveFlapText(f, flap.state(), true, { ...request, revision: -1 }))
  assert.throws(() => saveFlapText(f, flap.state(), true, { ...request, page: { type: 'text', title: 'x'.repeat(61) } }))
  assert.throws(() => saveFlapText(f, flap.state(), true, { ...request, page: { type: 'text', description: 'x'.repeat(1201) } }))
  let saved = saveFlapText(f, flap.state(), true, request)
  saved = saveFlapText(saved, flap.state(), true, { ...request, index: 1, page: { type: 'text', title: 'Two' } })
  saved = saveFlapText(saved, flap.state(), true, { ...request, index: 2, page: { type: 'text', description: 'Three' } })
  assert.throws(() => saveFlapText(saved, flap.state(), true, { ...request, index: 5 }))
  saved = saveFlapText(saved, flap.state(), true, { ...request, index: 1, page: { type: 'text', title: '  ', description: '\n' } })
  assert.deepEqual(saved.entries[0].custom, { ink: '#000000', text: 'spine', pages: [{ type: 'text', title: 'One' }, { type: 'text', description: 'Three' }] })
  flap.begin('text', flap.state().revision)
  flap.target('/a', false)
  assert.equal(flap.state().draft, null)
  assert.throws(() => saveFlapText({ ...saved, entries: [] }, flap.state(), true, request))
})

test('visible spread bounds share borders and keep the same page scale for all counts', async () => {
  const { flapBounds } = await import('../src/main/jFlap.ts')
  const album = { x: 0, y: 0, width: 937, height: 909 }
  const area = { x: 0, y: 0, width: 3400, height: 1200 }
  assert.equal(flapBounds(album, area, 2)!.width, 1586 + 6)
  assert.equal(flapBounds(album, area, 3)!.width, 2378 + 6)
  assert.equal(flapBounds(album, area, 3)!.height, 826)
  assert.equal(flapBounds(album, area, 5)!.width, 2378 + 6)
  const small = flapBounds(album, { ...area, width: 1600 }, 3)!
  assert.ok(small.x + small.width <= 1600)
  assert.equal(small.height, flapBounds(album, { ...area, width: 1600 }, 1)!.height)
})

test('add-page reveal is revision guarded and cleared by save, fold and retarget', () => {
  const flap = flapSession()
  flap.target('/a', true); flap.toggle()
  assert.equal(flap.reveal(true, -1), false)
  assert.equal(flap.reveal(true, flap.state().revision), true)
  assert.equal(flap.state().reveal, true)
  flap.saved()
  assert.equal(flap.state().reveal, false)
  flap.reveal(true, flap.state().revision); flap.fold()
  assert.equal(flap.state().reveal, false)
  assert.equal(flap.reveal(true, flap.state().revision), false)
  flap.toggle(); flap.reveal(true, flap.state().revision); flap.target('/b', true)
  assert.equal(flap.state().reveal, false)
})

test('five text pages can be saved, but a sixth is refused', async () => {
  const model = await import('../src/shared/jFlap.ts')
  const { saveFlapText } = await import('../src/main/jFlap.ts')
  const flap = flapSession()
  flap.target('/a', true); flap.toggle()
  let file: import('../src/main/rack.ts').RackFile = { sort: 'recent', entries: [{ dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1 }] }
  for (let index = 0; index < 5; index++) file = saveFlapText(file, flap.state(), true, { dir: '/a', revision: flap.state().revision, index, page: { type: 'text', title: String(index) } })
  assert.equal(model.FLAP_MAX_PAGES, 5)
  assert.equal(file.entries[0].custom?.pages?.length, 5)
  assert.throws(() => saveFlapText(file, flap.state(), true, { dir: '/a', revision: flap.state().revision, index: 5, page: { type: 'text', title: 'Six' } }), /Invalid page/)
  assert.equal(model.flapVisiblePages(true, 5, true), 3)
  assert.equal(model.flapSpreadWidth(794, 5), model.flapSpreadWidth(794, 3))
})

test('moving pages swaps neighbors, preserves fields, and guards session and rack membership', async () => {
  const { moveFlapPage } = await import('../src/main/jFlap.ts')
  const flap = flapSession()
  flap.target('/a', true); flap.toggle()
  const pages: import('../src/shared/jFlap.ts').FlapPage[] = [{ type: 'text', title: 'One' }, { type: 'image', image: 'a'.repeat(32) + '.jpg', source: 'b'.repeat(32) + '.jpg', crop: { x: 0, y: 0, width: 1, height: 1 } }, { type: 'text', title: 'Three' }]
  const file: import('../src/main/rack.ts').RackFile = { sort: 'recent', entries: [{ dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1, custom: { text: 'spine', pages } }] }
  const right = moveFlapPage(file, flap.state(), true, 1, 1)
  assert.deepEqual(right.entries[0].custom, { text: 'spine', pages: [pages[0], pages[2], pages[1]] })
  assert.deepEqual(moveFlapPage(right, flap.state(), true, 2, -1), file)
  assert.deepEqual(file.entries[0].custom?.pages, pages)
  for (const [index, delta] of [[0, -1], [2, 1], [-1, 1], [3, -1], [0.5, 1]] as const) assert.equal(moveFlapPage(file, flap.state(), true, index, delta), file)
  assert.throws(() => moveFlapPage(file, flap.state(), false, 0, 1), /no longer available/)
  assert.throws(() => moveFlapPage({ ...file, entries: [] }, flap.state(), true, 0, 1), /Album changed/)
  flap.fold()
  assert.throws(() => moveFlapPage(file, flap.state(), true, 0, 1), /no longer available/)
})

test('sweep keeps every image and source after moving pages', async () => {
  const { moveFlapPage } = await import('../src/main/jFlap.ts')
  const root = mkdtempSync(join(tmpdir(), 'jflap-move-'))
  const covers = join(root, 'covers'), images = join(root, 'jflap')
  try {
    mkdirSync(covers); mkdirSync(images)
    const pages = ['a', 'c'].map(c => ({ type: 'image' as const, image: c.repeat(32) + '.jpg', source: (c === 'a' ? 'b' : 'd').repeat(32) + '.jpg', crop: { x: 0, y: 0, width: 1, height: 1 } }))
    const names = pages.flatMap(page => [page.image, page.source]).sort()
    for (const name of names) writeFileSync(join(images, name), name)
    writeFileSync(join(images, 'e'.repeat(32) + '.jpg'), 'orphan')
    const flap = flapSession()
    flap.target('/a', true); flap.toggle()
    const file: import('../src/main/rack.ts').RackFile = { sort: 'recent', entries: [{ dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1, custom: { pages } }] }
    const moved = moveFlapPage(file, flap.state(), true, 0, 1)
    assert.deepEqual(moved.entries[0].custom?.pages, [pages[1], pages[0]])
    sweepImages(moved, covers, images)
    assert.deepEqual(readdirSync(images).sort(), names)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
