import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateFlapImage, centreCrop } from '../src/main/jFlapImage.ts'
import { storedImageCrop } from '../src/shared/jFlapImage.ts'

test('stored crops must fit the real decoded source, not just the 2000 pixel storage bound', () => {
  const size = { width: 600, height: 400 }
  const valid = { x: 100, y: 0, width: 400, height: 400 }
  assert.deepEqual(storedImageCrop(size, valid), valid)
  for (const crop of [
    { x: 300, y: 0, width: 400, height: 400 },
    { x: 0, y: 100, width: 400, height: 400 },
    { x: 0, y: 0, width: 800, height: 800 }
  ]) assert.throws(() => storedImageCrop(size, crop), /crop/i)
})

test('image picker rejects files over 10 MiB before decoding and retains the dimension guard', () => {
  for (const ext of ['jpg', 'JPEG', 'png', 'webp']) assert.doesNotThrow(() => validateFlapImage(`picture.${ext}`, 10 * 1024 * 1024, { width: 10000, height: 1 }))
  for (const [file, bytes, size] of [
    ['x.gif', 1, { width: 2, height: 2 }], ['x.png', 10 * 1024 * 1024 + 1, { width: 2, height: 2 }],
    ['x.png', 1, { width: 10001, height: 2 }], ['x.png', 1, { width: 0, height: 0 }]
  ] as const) assert.throws(() => validateFlapImage(file, bytes, size), /image|large|10/i)
  assert.deepEqual(centreCrop({ width: 1600, height: 900 }), { x: 350, y: 0, width: 900, height: 900 })
})

import { flapImages } from '../src/main/jFlapImage.ts'
import { parseAlbumCustom } from '../src/main/rack.ts'
import type { FlapState } from '../src/shared/jFlap.ts'
const initial = (): FlapState => ({ dir: '/a', eligible: true, open: true, revision: 1, draft: null, reveal: false, message: null, pages: [] })
const processed = { size: { width: 200, height: 200 }, jpeg: Buffer.from('crop'), source: Buffer.from('source'), crop: { x: 0, y: 50, width: 100, height: 100 } }
test('image pages can fill slots four and five, but not a sixth', async () => {
  const state = initial()
  state.pages = Array.from({ length: 3 }, () => ({ type: 'text', title: 'Existing' }))
  const images = flapImages(() => state)
  for (const index of [3, 4]) {
    const at = { dir: '/a', revision: 1, index }
    const pick = await images.pick(at, true, async () => processed)
    const plan = images.plan({ ...at, token: pick!.token }, true)
    state.pages.push(plan.page)
  }
  await assert.rejects(images.pick({ dir: '/a', revision: 1, index: 5 }, true, async () => processed), /Invalid page/)
})
test('image picks are album/page scoped, cancel leaves pages unchanged, and stale dialogs cannot return tokens', async () => {
  let state = initial()
  const images = flapImages(() => state)
  const scope = { dir: '/a', revision: 1, index: 0 }
  assert.equal(await images.pick(scope, true, async () => null), null)
  assert.deepEqual(state.pages, [])
  let resolve!: (p: typeof processed) => void
  const pending = images.pick(scope, true, () => new Promise(r => { resolve = r }))
  state = { ...state, dir: '/b', revision: 2 }
  resolve(processed)
  assert.equal(await pending, null)
  state = initial()
  const pick = await images.pick(scope, true, async () => processed)
  assert.ok(pick)
  assert.throws(() => images.plan({ ...scope, index: 1, token: pick.token }, true), /page|changed/i)
  assert.throws(() => images.plan({ ...scope, token: pick.token }, false), /available/i)
  assert.throws(() => images.plan({ ...scope, token: pick.token, path: '/tmp/x', jpeg: 'bytes' }, true), /invalid/i)
  const plan = images.plan({ ...scope, token: pick.token }, true)
  assert.match(plan.page.image, /^[a-f0-9]{32}\.jpg$/)
  assert.match(plan.page.source, /^[a-f0-9]{32}\.jpg$/)
  assert.deepEqual(plan.page.crop, processed.crop)
  assert.deepEqual(parseAlbumCustom({ pages: [plan.page] })?.pages, [plan.page])
  assert.equal(parseAlbumCustom({ pages: [{ ...plan.page, image: '../escape.jpg' }] }), undefined)
  assert.equal(parseAlbumCustom({ pages: [{ ...plan.page, source: '/tmp/a.jpg' }] }), undefined)
  images.discard()
  assert.throws(() => images.plan({ ...scope, token: pick.token }, true), /image|changed/i)
})

import { saveFlapImage } from '../src/main/jFlapImage.ts'
test('image save preserves current album fields and retains token when persistence fails', async () => {
  const state = initial(), images = flapImages(() => state)
  const at = { dir: '/a', revision: 1, index: 0 }
  const pick = await images.pick(at, true, async () => processed)
  const file = { sort: 'recent' as const, entries: [{ dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1, custom: { text: 'updated' } }] }
  const plan = images.plan({ ...at, token: pick!.token }, true)
  assert.throws(() => saveFlapImage(file, state, at.index, plan.page, () => { throw new Error('Disk full') }), /Disk full/)
  assert.equal(file.entries[0].custom.text, 'updated')
  assert.doesNotThrow(() => images.plan({ ...at, token: pick!.token }, true))
  const saved = saveFlapImage(file, state, 0, plan.page, () => {})
  assert.equal(saved.entries[0].custom?.text, 'updated')
  assert.deepEqual(saved.entries[0].custom?.pages, [plan.page])
})

test('invalid image errors propagate; canceled replacements preserve the pending crop; newer dialogs supersede older ones', async () => {
  const state = initial(), images = flapImages(() => state)
  const scope = { dir: '/a', revision: 1, index: 0 }
  await assert.rejects(images.pick(scope, true, async () => { throw new Error('That image could not be read') }), /could not be read/)
  const first = await images.pick(scope, true, async () => processed)
  assert.equal(await images.pick(scope, true, async () => null), null)
  assert.doesNotThrow(() => images.plan({ ...scope, token: first!.token }, true))
  let resolve!: (p: typeof processed) => void
  const older = images.pick(scope, true, () => new Promise(r => { resolve = r }))
  const newer = await images.pick(scope, true, async () => ({ ...processed, jpeg: Buffer.from('new crop') }))
  resolve(processed)
  assert.equal(await older, null)
  assert.throws(() => images.plan({ ...scope, token: first!.token }, true), /changed/)
  assert.doesNotThrow(() => images.plan({ ...scope, token: newer!.token }, true))
  state.open = false
  assert.throws(() => images.plan({ ...scope, token: newer!.token }, true), /available/)
})

test('WebP decode replies require the current album/page token and validated JPEG bytes before a save is possible', async () => {
  const state = initial(), images = flapImages(() => state)
  const at = { dir: '/a', revision: 1, index: 0 }
  const pick = await images.pick(at, true, async () => ({ webp: new Uint8Array([82, 73, 70, 70]) }))
  assert.ok(pick && 'webp' in pick)
  const jpeg = new Uint8Array([255, 216, 255, 217])
  const reply = { ...at, token: pick.token, jpeg }
  assert.throws(() => images.plan({ ...at, token: pick.token }, true), /changed/)
  assert.throws(() => images.decoded(reply, false, () => processed), /available/)
  assert.throws(() => images.decoded({ ...reply, index: 1 }, true, () => processed), /page|changed/)
  assert.throws(() => images.decoded({ ...reply, path: '/tmp/injected' }, true, () => processed), /invalid/i)
  assert.throws(() => images.decoded({ ...reply, jpeg: new Uint8Array([1, 2]) }, true, () => processed), /JPEG/)
  assert.throws(() => images.decoded({ ...reply, jpeg: new Uint8Array(50 * 1024 * 1024 + 1) }, true, () => processed), /JPEG/)
  assert.throws(() => images.decoded(reply, true, () => { throw Error('Invalid decoded image') }), /Invalid decoded/)
  const ready = images.decoded(reply, true, bytes => { assert.deepEqual(bytes, jpeg); return processed })
  assert.match(ready.dataUrl, /^data:image\/jpeg;base64,/)
  assert.doesNotThrow(() => images.plan({ ...at, token: ready.token }, true))
  assert.throws(() => images.decoded(reply, true, () => processed), /changed/)
  const stale = await images.pick(at, true, async () => ({ webp: new Uint8Array([1]) }))
  images.discard()
  assert.throws(() => images.decoded({ ...reply, token: stale!.token }, true, () => processed), /changed/)
})

test('editable previews expose bounded source and saves re-crop it without replacing the source', async () => {
  const state = initial(), images = flapImages(() => state)
  const at = { dir: '/a', revision: 1, index: 0 }
  const image = { ...processed, size: { width: 900, height: 600 }, crop: { x: 150, y: 0, width: 600, height: 600 } }
  const pick = await images.pick(at, true, async () => image)
  assert.ok(pick && !('webp' in pick))
  assert.equal(pick.dataUrl, 'data:image/jpeg;base64,' + Buffer.from('source').toString('base64'))
  assert.deepEqual(pick.size, image.size)
  assert.deepEqual(pick.crop, image.crop)
  const crop = { x: 300, y: 150, width: 300, height: 300 }
  const plan = images.plan({ ...at, token: pick.token, crop }, true, (source, rect) => {
    assert.deepEqual(source, image.source)
    assert.deepEqual(rect, crop)
    return Buffer.from('recropped')
  })
  assert.deepEqual(plan.page.crop, crop)
  assert.deepEqual(plan.writes[0].bytes, Buffer.from('recropped'))
  assert.deepEqual(plan.writes[1].bytes, image.source)
  for (const invalid of [{ ...crop, x: NaN }, { ...crop, width: 0 }, { ...crop, x: 899 }, { ...crop, width: 2, height: 2 }]) {
    assert.throws(() => images.plan({ ...at, token: pick.token, crop: invalid }, true, () => Buffer.from('bad')), /crop/i)
  }
})
