import { open, lstat, rename, unlink } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { LYRICS_MAX_BYTES, lyricsExtension, lyricsFileText, preferredLyrics } from '@shared/lyricsFile'
import type { Lyrics } from '@shared/protocol'

export function lyricsSidecarPath(song: string, extension: string): string {
  if (!isAbsolute(song)) throw new Error('The song path must be absolute.')
  if (extension !== '.lrc' && extension !== '.txt') throw new Error('Invalid lyrics extension.')
  const folder = dirname(resolve(song))
  const target = join(folder, basename(song, extname(song)) + extension)
  if (dirname(target) !== folder || target === resolve(song)) throw new Error('Lyrics must be saved inside the song folder, separately from the song.')
  return target
}

export async function readLyricsFile(file: string): Promise<string> {
  if (!['.lrc', '.txt'].includes(extname(file).toLowerCase())) throw new Error('Choose a .lrc or .txt lyrics file.')
  const handle = await open(file, 'r')
  try {
    const stat = await handle.stat()
    if (!stat.isFile()) throw new Error('Choose a lyrics file.')
    if (stat.size > LYRICS_MAX_BYTES) throw new Error('Lyrics must be 256 KB or smaller.')
    // Bound the read too: the file may grow after stat.
    const buffer = Buffer.alloc(LYRICS_MAX_BYTES + 1)
    let length = 0
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null)
      if (!bytesRead) break
      length += bytesRead
    }
    if (length > LYRICS_MAX_BYTES) throw new Error('Lyrics must be 256 KB or smaller.')
    let text: string
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length)) }
    catch (error) { throw new Error('The lyrics file must use UTF-8 text.', { cause: error }) }
    return lyricsFileText(text)
  } finally { await handle.close() }
}

export async function readLyricsSidecars(song: string, embedded: Lyrics): Promise<Lyrics> {
  for (const extension of ['.lrc', '.txt']) {
    try { return preferredLyrics(await readLyricsFile(lyricsSidecarPath(song, extension)), null, embedded) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[main] lyrics sidecar unreadable', error)
    }
  }
  return embedded
}

export async function saveLyricsSidecar(song: string, value: unknown): Promise<Lyrics> {
  const text = lyricsFileText(value)
  const extension = lyricsExtension(text)
  const target = lyricsSidecarPath(song, extension)
  const temporary = join(dirname(target), `.${basename(target)}.${randomUUID()}.tmp`)
  try {
    if (extension === '.txt' && await lstat(lyricsSidecarPath(song, '.lrc')).catch(e => {
      if (e.code === 'ENOENT') return null
      throw e
    })) throw new Error('An .lrc sidecar already exists. Keep its timestamps when editing; it takes priority over .txt.')
    const existing = await lstat(target).catch(e => {
      if (e.code === 'ENOENT') return null
      throw e
    })
    if (existing?.isSymbolicLink()) throw new Error('Cannot replace a symbolic link lyrics file.')
    const handle = await open(temporary, 'wx', 0o600)
    try { await handle.writeFile(text, 'utf8'); await handle.sync() }
    finally { await handle.close() }
    await rename(temporary, target)
    return preferredLyrics(text, null, { kind: 'none' })
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    throw new Error(code === 'EACCES' || code === 'EROFS' || code === 'EPERM'
      ? 'Cannot save lyrics: the song folder is read-only. Choose a writable folder for the song.'
      : `Cannot save lyrics: ${(error as Error).message}`, { cause: error })
  } finally { await unlink(temporary).catch(() => {}) }
}
