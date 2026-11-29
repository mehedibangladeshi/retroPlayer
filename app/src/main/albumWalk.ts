// Recursive album import: finds every album folder under the folders the user chose.
// An album is a folder that directly holds >= 2 audio files; a folder with exactly one is a single, skipped and counted.
import { opendir } from 'node:fs/promises'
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
}

const isAudio = (name: string): boolean => (SUPPORTED_EXTENSIONS as readonly string[]).includes(extname(name).slice(1).toLowerCase())

/** Walks each root (followed, it is the user's explicit choice) and its subfolders. Never throws. */
export async function walkAlbums(roots: string[], limits: Limits = LIMITS): Promise<WalkResult> {
  const found = new Set<string>()
  const r: WalkResult = { albums: [], singles: 0, unreadable: [], capped: false, tooLarge: 0, tooMany: null }
  const queue = roots.map((dir) => ({ dir, depth: 0 }))
  let visited = 0
  for (let job = queue.shift(); job; job = queue.shift()) {
    if (visited++ >= limits.folders) { r.tooMany = 'folders'; break }
    let audio = 0
    let read = 0
    try {
      // opendir streams entries, so a folder with millions of them is never listed whole; break closes it.
      for await (const e of await opendir(job.dir)) {
        if (read++ >= limits.entries) { r.tooLarge++; break }
        // Dirents use lstat semantics: a symlinked folder is a symlink, not a directory, so it is never followed.
        if (e.isDirectory()) {
          if (job.depth < limits.depth) queue.push({ dir: join(job.dir, e.name), depth: job.depth + 1 })
          else r.capped = true
        } else if ((e.isFile() || e.isSymbolicLink()) && isAudio(e.name)) audio++ // the engine scan validates linked files
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOTDIR') r.unreadable.push(job.dir) // a dropped file is not an error
      continue
    }
    if (audio >= 2) {
      found.add(job.dir)
      if (found.size >= limits.albums && queue.length) { r.tooMany = 'albums'; break }
    } else if (audio === 1) r.singles++
  }
  r.albums = [...found]
  return r
}

/** Sends items in batches of `batch`, pausing between batches, so a big import does not flood the engine. */
export async function sendPaced<T>(items: T[], batch: number, send: (item: T) => void, pause: () => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i++) {
    if (i > 0 && i % batch === 0) await pause()
    send(items[i])
  }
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
