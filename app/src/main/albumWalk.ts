// Recursive album import: finds every album folder under the folders the user chose.
// An album is a folder that directly holds >= 2 audio files; a folder with exactly one is a single, skipped and counted.
import { lstat, opendir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { SUPPORTED_EXTENSIONS } from '@shared/protocol'

// Hard bounds so a huge or hostile tree cannot run the walk (or the engine queue) away.
export const LIMITS = {
  depth: 8, // folder levels below the chosen folder
  folders: 5000, // folders visited in one import
  albums: 2000, // albums returned by one import
  entries: 20000 // entries read from one folder
}
export type Limits = typeof LIMITS

export interface WalkResult {
  albums: string[]
  singles: number
  unreadable: string[] // folders that could not be listed (permissions, vanished)
  capped: boolean // a folder at the depth cap still had subfolders that were not walked
  tooLarge: number // folders with more entries than LIMITS.entries, read only in part
  tooMany: 'folders' | 'albums' | null // the walk stopped early at this bound
  symlinkRoot: boolean // a chosen folder is a symlink: the import is refused and nothing is walked
}

export const SYMLINK_ROOT = 'Import skipped: the chosen folder is a shortcut (symlink); pick the real folder.'

/** Locale-independent (UTF-16 code unit) order, so a walk lists the same folders in the same order on every machine. */
export const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

const isAudio = (name: string): boolean => (SUPPORTED_EXTENSIONS as readonly string[]).includes(extname(name).slice(1).toLowerCase())

/** Walks each root and its subfolders breadth first, in sorted order. A symlinked root refuses the whole import. Never throws. */
export async function walkAlbums(roots: string[], limits: Limits = LIMITS): Promise<WalkResult> {
  const found = new Set<string>()
  const r: WalkResult = { albums: [], singles: 0, unreadable: [], capped: false, tooLarge: 0, tooMany: null, symlinkRoot: false }
  const queue = [...roots].sort(byName).map((dir) => ({ dir, depth: 0 }))
  let visited = 0
  for (let job = queue.shift(); job; job = queue.shift()) {
    if (visited++ >= limits.folders) { r.tooMany = 'folders'; break }
    let audio = 0
    let read = 0
    const subdirs: string[] = []
    try {
      // lstat right before reading: a folder swapped for a symlink after it was listed is not followed.
      if ((await lstat(job.dir)).isSymbolicLink()) {
        if (job.depth > 0) continue
        return { ...r, symlinkRoot: true }
      }
      // opendir streams entries, so a folder with millions of them is never listed whole; break closes it.
      for await (const e of await opendir(job.dir)) {
        if (read++ >= limits.entries) { r.tooLarge++; break }
        // Dirents use lstat semantics: a symlinked folder is a symlink, not a directory, so it is never followed.
        if (e.isDirectory()) {
          if (job.depth < limits.depth) subdirs.push(e.name)
          else r.capped = true
        } else if ((e.isFile() || e.isSymbolicLink()) && isAudio(e.name)) audio++ // the engine scan validates linked files
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOTDIR') r.unreadable.push(job.dir) // a dropped file is not an error
      continue
    }
    // opendir order is the filesystem's; sorting makes the queue (and so the album order) the same on every run.
    for (const name of subdirs.sort(byName)) queue.push({ dir: join(job.dir, name), depth: job.depth + 1 })
    if (audio >= 2) {
      found.add(job.dir)
      if (found.size >= limits.albums && queue.length) { r.tooMany = 'albums'; break }
    } else if (audio === 1) r.singles++
  }
  r.albums = [...found]
  return r
}

export const IMPORT_STALLED = 'Import stopped: the engine did not answer.'

/** Scans items one at a time, each after the previous one settles. `scan` resolves true on an answer, false on a
 *  timeout; `maxMisses` timeouts in a row stop the run (false), so a dead engine cannot hold the import for hours. */
export async function scanInOrder<T>(items: T[], scan: (item: T) => Promise<boolean>, maxMisses = 3): Promise<boolean> {
  let misses = 0
  for (const item of items) {
    misses = (await scan(item)) ? 0 : misses + 1
    if (misses >= maxMisses) return false
  }
  return true
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** The rack header's one-line import result. */
export function importMessage(r: { added: number; singles: number; unreadable: number; capped: boolean; tooLarge: number; tooMany: WalkResult['tooMany'] }): string {
  const parts = [`${count(r.added, 'album', 'albums')} added`, `${count(r.singles, 'single', 'singles')} skipped`]
  if (r.unreadable) parts.push(`${count(r.unreadable, 'folder', 'folders')} unreadable`)
  if (r.tooLarge) parts.push(`${count(r.tooLarge, 'folder', 'folders')} too large (partly read)`)
  if (r.capped) parts.push(`stopped at ${LIMITS.depth} levels deep`)
  if (r.tooMany === 'folders') parts.push(`stopped after ${LIMITS.folders} folders`)
  if (r.tooMany === 'albums') parts.push(`stopped at ${LIMITS.albums} albums`)
  return parts.join(', ')
}

export const IMPORT_BUSY = 'An import is already running'
