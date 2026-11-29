import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { importMessage, LIMITS, sendPaced, walkAlbums } from '../src/main/albumWalk.ts'

// Builds a temp tree from { 'a/b/x.flac': '' }-style paths; a trailing '/' makes an empty folder.
function tree(paths: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'albumwalk-'))
  for (const p of paths) {
    const full = join(root, p)
    if (p.endsWith('/')) mkdirSync(full, { recursive: true })
    else { mkdirSync(join(full, '..'), { recursive: true }); writeFileSync(full, '') }
  }
  return root
}

test('walkAlbums: albums at depth 1, 2 and 4; the parent only with >= 2 audio files of its own', async () => {
  const root = tree(['d1/a.flac', 'd1/b.mp3', 'x/d2/a.wav', 'x/d2/b.ogg', 'x/y/z/d4/a.m4a', 'x/y/z/d4/b.aac', 'loose.flac'])
  const r = await walkAlbums([root])
  assert.deepEqual([...r.albums].sort(), [join(root, 'd1'), join(root, 'x/d2'), join(root, 'x/y/z/d4')].sort())
  assert.equal(r.singles, 1)
  const withParent = await walkAlbums([tree(['a.flac', 'b.FLAC', 'sub/c.mp3'])])
  assert.equal(withParent.albums.length, 1)
  assert.equal(withParent.singles, 1)
})

test('walkAlbums: 0 or 1 audio file is no album; non-audio files do not count', async () => {
  const root = tree(['empty/', 'one/a.flac', 'one/cover.jpg', 'text/a.txt', 'text/b.txt'])
  const r = await walkAlbums([root])
  assert.deepEqual(r.albums, [])
  assert.equal(r.singles, 1)
  assert.deepEqual(r.unreadable, [])
  assert.equal(r.capped, false)
})

test('walkAlbums: goes 8 levels below the chosen folder, no deeper, and reports the cap', async () => {
  const eight = '1/2/3/4/5/6/7/8'
  const root = tree([`${eight}/a.flac`, `${eight}/b.flac`, `${eight}/9/a.flac`, `${eight}/9/b.flac`])
  const r = await walkAlbums([root])
  assert.deepEqual(r.albums, [join(root, eight)])
  assert.equal(r.capped, true)
  assert.equal(LIMITS.depth, 8)
})

test('walkAlbums: symlinked folders are skipped, so a loop cannot hang the walk', async () => {
  const root = tree(['real/a.flac', 'real/b.flac'])
  symlinkSync(root, join(root, 'real', 'loop'), 'dir')
  symlinkSync(join(root, 'real'), join(root, 'alias'), 'dir')
  const r = await walkAlbums([root])
  assert.deepEqual(r.albums, [join(root, 'real')])
})

test('walkAlbums: an unreadable folder is reported and the rest continues', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async () => {
  const root = tree(['locked/a.flac', 'locked/b.flac', 'ok/a.flac', 'ok/b.flac'])
  chmodSync(join(root, 'locked'), 0o000)
  try {
    const r = await walkAlbums([root])
    assert.deepEqual(r.albums, [join(root, 'ok')])
    assert.deepEqual(r.unreadable, [join(root, 'locked')])
  } finally { chmodSync(join(root, 'locked'), 0o755) }
})

test('walkAlbums: a missing root or a file root never throws', async () => {
  const root = tree(['a.flac'])
  const r = await walkAlbums([join(root, 'gone'), join(root, 'a.flac')])
  assert.deepEqual(r.albums, [])
  assert.equal(r.unreadable.length, 1)
})

test('walkAlbums: overlapping roots list each album once', async () => {
  const root = tree(['al/a.flac', 'al/b.flac'])
  const r = await walkAlbums([root, join(root, 'al')])
  assert.deepEqual(r.albums, [join(root, 'al')])
})

const small = { ...LIMITS, folders: 3, albums: 2, entries: 3 }

test('walkAlbums: stops after the max number of folders visited', async () => {
  const root = tree(['a/', 'b/', 'c/', 'd/', 'e/'])
  const r = await walkAlbums([root], small)
  assert.equal(r.tooMany, 'folders')
})

test('walkAlbums: returns at most the max number of albums', async () => {
  const root = tree(['a/1.flac', 'a/2.flac', 'b/1.flac', 'b/2.flac', 'c/1.flac', 'c/2.flac'])
  const r = await walkAlbums([root], { ...small, folders: 100 })
  assert.equal(r.albums.length, 2)
  assert.equal(r.tooMany, 'albums')
})

test('walkAlbums: reads at most the max entries of one folder and counts it as too large', async () => {
  const root = tree(['big/1.flac', 'big/2.flac', 'big/3.flac', 'big/4.flac', 'big/5.flac'])
  const r = await walkAlbums([root], { ...small, folders: 100 })
  assert.deepEqual(r.albums, [join(root, 'big')])
  assert.equal(r.tooLarge, 1)
})

test('sendPaced: sends in batches with a pause between them', async () => {
  const log: string[] = []
  await sendPaced(['a', 'b', 'c', 'd', 'e'], 2, (x) => log.push(x), async () => { log.push('|') })
  assert.deepEqual(log, ['a', 'b', '|', 'c', 'd', '|', 'e'])
})

const base = { added: 0, singles: 0, unreadable: 0, capped: false, tooLarge: 0, tooMany: null }

test('importMessage: counts, plurals and the extra notes', () => {
  assert.equal(importMessage({ ...base, added: 5, singles: 3 }), '5 albums added, 3 singles skipped')
  assert.equal(importMessage({ ...base, added: 1, singles: 1 }), '1 album added, 1 single skipped')
  assert.equal(importMessage({ ...base, unreadable: 2, capped: true }), '0 albums added, 0 singles skipped, 2 folders unreadable, stopped at 8 levels deep')
  assert.equal(importMessage({ ...base, tooLarge: 1, tooMany: 'folders' }), `0 albums added, 0 singles skipped, 1 folder too large (partly read), stopped after ${LIMITS.folders} folders`)
  assert.equal(importMessage({ ...base, tooMany: 'albums' }), `0 albums added, 0 singles skipped, stopped at ${LIMITS.albums} albums`)
})
