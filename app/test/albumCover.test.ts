import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { coverName, mergeCover, planCoverOnly } from '../src/main/albumEdit.ts'
import { isCassetteDesign } from '../src/shared/cassettes.ts'
import { showCoverButtons } from '../src/shared/albumCover.ts'
import type { RackEntry } from '../src/main/rack.ts'

// The Cover art window's edit button (album:setCover): main picks the target and the file name, never the renderer.
const entry = (over: Partial<RackEntry> = {}): RackEntry => ({ dir: '/m/a', text: 'A', image: null, bg: '#112233', ink: '#ffffff', lastUsed: 1, ...over })
const bytes = Buffer.from([9, 8, 7])
const src = (rel: string): string => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8')

test('planCoverOnly: replaces only the cover of the playing album, named from the bytes', () => {
  const custom = { cover: 'aaaaaaaa.jpg', text: 'Hi', spineOffset: 0.3, ink: '#000000' }
  const p = planCoverOnly([entry({ dir: '/m/b' }), entry({ design: 'blue', custom })], '/m/a', bytes)
  assert.deepEqual(p, { dir: '/m/a', design: 'blue', custom: { ...custom, cover: coverName(bytes) }, write: { name: coverName(bytes), jpeg: bytes }, coverOnly: true })
})

test('planCoverOnly: no playing album, or one not in the rack, is a no-op', () => {
  assert.equal(planCoverOnly([entry()], null, bytes), null)
  assert.equal(planCoverOnly([entry()], '/m/gone', bytes), null)
})

test('planCoverOnly: an entry without a design gets a valid one and no other custom fields', () => {
  const p = planCoverOnly([entry()], '/m/a', bytes)
  assert.ok(p && isCassetteDesign(p.design))
  assert.deepEqual(p?.custom, { cover: coverName(bytes) })
})

test('mergeCover: an Edit save committed after the snapshot keeps its design, text and colours', () => {
  const snapshot = entry({ design: 'blue', custom: { text: 'Old', spineColor: '#111111', cover: 'old.jpg' } })
  const plan = planCoverOnly([snapshot], '/m/a', bytes)!
  const latest = entry({ design: 'red', custom: { text: 'New', spineColor: '#222222', ink: '#ffffff', cover: 'old.jpg' } })
  assert.deepEqual(mergeCover(latest, plan.write!.name), { design: 'red', custom: { text: 'New', spineColor: '#222222', ink: '#ffffff', cover: coverName(bytes) } })
})

test('a cover-only save merges into the rack entry read after every await, right before the write', () => {
  const fn = src('main/index.ts').match(/async function applyAlbumEdit[\s\S]*?\n\}/)![0]
  const merge = fn.indexOf('mergeCover(')
  assert.ok(merge > fn.lastIndexOf('await '), 'merge after the last await')
  assert.ok(merge < fn.indexOf('setRack('), 'merge before the write')
})

test('a cover-only save updates only the open Edit window\'s saved cover, not its form', () => {
  const main = src('main/index.ts').match(/async function setAlbumCover[\s\S]*?\n\}/)![0]
  assert.doesNotMatch(main, /albumEditChanged/)
  assert.match(main, /IPC\.albumEditCover/)
  assert.match(src('shared/api.ts'), /onAlbumEditCover\(cb: \(u: \{ dir: string; cover: string \| null \}\) => void\): \(\) => void/)
  assert.match(src('preload/index.ts'), /ipcRenderer\.on\(IPC\.albumEditCover, listener\)/)
  const view = src('renderer/src/views/EditView.tsx')
  const handler = view.match(/onAlbumEditCover\([\s\S]*?\)\)/)![0]
  assert.match(handler, /setState\(\(s\) => \(s && s\.dir === u\.dir \? \{ \.\.\.s, cover: u\.cover \} : s\)\)/)
  assert.doesNotMatch(handler, /setForm|setPicked/)
})

test('album:setCover takes no renderer argument and checks the sender', () => {
  assert.match(src('preload/index.ts'), /setAlbumCover: \(\) => ipcRenderer\.invoke\(IPC\.setAlbumCover\)/)
  assert.match(src('shared/api.ts'), /setAlbumCover: 'album:setCover'/)
  assert.match(src('main/index.ts'), /ipcMain\.handle\(IPC\.setAlbumCover, \(e, clear: unknown\) => \(fromAppWindow\(e\) \?/)
  assert.match(src('main/index.ts'), /clear === true/)
})

test('Cover art window: the edit button shows only with an album loaded and calls setAlbumCover', () => {
  const view = src('renderer/src/views/AlbumView.tsx')
  assert.match(view, /\{album && showCoverButtons\(mode, !!flap\?\.open\) && \(\s*<div className="al-cover-controls"[^\n]*>\s*<button[\s\S]*?<button type="button" className="al-coveredit" aria-label="Change cover art"/)
  assert.match(view, /window\.retro\.setAlbumCover\(\)/)
  assert.doesNotMatch(view, /app-region|WebkitAppRegion/)
})

// The cover buttons only belong to the cover tab, and only while the J-Flap is closed.
test('showCoverButtons: shown on the cover tab with the J-Flap closed, hidden otherwise', () => {
  assert.equal(showCoverButtons('cover', false), true)
  assert.equal(showCoverButtons('cover', true), false)
  assert.equal(showCoverButtons('lyric', false), false)
  assert.equal(showCoverButtons('lyric', true), false)
})
