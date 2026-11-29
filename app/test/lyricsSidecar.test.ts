import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, readdir, symlink, rm, chmod } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { lyricsSidecarPath, readLyricsFile, readLyricsSidecars, saveLyricsSidecar } from '../src/main/lyricsSidecar.ts'

test('sidecar save is atomic, uses song basename, and survives later loads', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lyrics-test-'))
  try {
    const song = join(dir, '01. Song.flac')
    assert.equal(lyricsSidecarPath(song, '.txt'), join(dir, '01. Song.txt'))
    assert.throws(() => lyricsSidecarPath('../song.flac', '.txt'), /absolute/i)
    assert.throws(() => lyricsSidecarPath(song, '../escape'), /extension/i)
    await saveLyricsSidecar(song, '\uFEFFHello')
    assert.equal(await readFile(join(dir, '01. Song.txt'), 'utf8'), 'Hello')
    await saveLyricsSidecar(song, 'Changed')
    assert.deepEqual(await readLyricsSidecars(song, { kind: 'none' }), { kind: 'plain', text: 'Changed' })
    await saveLyricsSidecar(song, '[00:01.00]Timed')
    assert.deepEqual(await readLyricsSidecars(song, { kind: 'plain', text: 'tags' }), { kind: 'timed', cues: [{ positionMs: 1000, text: 'Timed' }] })
    await assert.rejects(saveLyricsSidecar(song, 'Hidden by lrc'), /lrc/i)
    assert.equal(await readFile(join(dir, '01. Song.txt'), 'utf8'), 'Changed')
    assert.deepEqual((await readdir(dir)).sort(), ['01. Song.lrc', '01. Song.txt'])
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('picked files enforce extension, byte cap, BOM and strict UTF-8; symlinks cannot redirect saves', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lyrics-import-'))
  try {
    const file = join(dir, 'import.txt')
    await writeFile(file, '\uFEFFLoaded')
    assert.equal(await readLyricsFile(file), 'Loaded')
    await writeFile(file, Buffer.from([0xff]))
    await assert.rejects(readLyricsFile(file), /UTF-8/)
    await writeFile(file, 'a'.repeat(262145))
    await assert.rejects(readLyricsFile(file), /256/)
    await assert.rejects(readLyricsFile(join(dir, 'file.png')), /lrc|txt/)
    await writeFile(file, 'keep me')
    await symlink(file, join(dir, 'song.txt'))
    await assert.rejects(saveLyricsSidecar(join(dir, 'song.wav'), 'replace'), /symbolic|symlink/i)
    assert.equal(await readFile(file, 'utf8'), 'keep me')
    await assert.rejects(saveLyricsSidecar(join(dir, 'missing', 'song.wav'), 'Lyrics'), /save lyrics/i)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('read-only song folders return a readable error and preserve existing lyrics', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lyrics-readonly-'))
  const song = join(dir, 'song.wav')
  try {
    await saveLyricsSidecar(song, 'Original')
    await chmod(dir, 0o555)
    await assert.rejects(saveLyricsSidecar(song, 'Changed'), /song folder is read-only/)
    assert.equal(await readFile(join(dir, 'song.txt'), 'utf8'), 'Original')
  } finally { await chmod(dir, 0o755); await rm(dir, { recursive: true, force: true }) }
})
