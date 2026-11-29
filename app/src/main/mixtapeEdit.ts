import type { Command, Status } from '@shared/protocol'

export interface EditPlayback { path: string | null; status: Status; positionMs: number }

export function missingMixtapePaths(paths: string[], exists: (path: string) => boolean): string[] {
  return paths.filter(path => !exists(path))
}

/** The engine retains its previous list after rejecting an empty/unplayable loadPaths. */
export function blocksMixtapePlayback(paths: string[], type: string, exists: (path: string) => boolean): boolean {
  return ['play', 'next', 'previous', 'playIndex'].includes(type) && !paths.some(exists)
}

/** Input indexes belong to the stored list, including missing files. The engine skips those on load. */
export function editPlaybackCommands(before: string[], paths: string[], current: EditPlayback | null, exists: (path: string) => boolean = () => true): Command[] {
  if (!current) return []
  const oldIndex = current.path ? before.indexOf(current.path) : -1
  const matches = paths.flatMap((path, i) => path === current.path ? [i] : [])
  // Duplicate rows share one playing path; choose the nearest occurrence as the new cursor.
  const kept = matches.sort((a, b) => Math.abs(a - oldIndex) - Math.abs(b - oldIndex))[0]
  const next = kept ?? (oldIndex >= 0 ? oldIndex : 0)
  const ended = !paths.length || next >= paths.length || !paths.slice(next).some(exists)
  if (kept !== undefined && !ended) return [{ v: 1, type: 'loadPaths', paths: [...paths], index: kept, play: false, keepPlaying: true }]
  const commands: Command[] = paths.length ? [{ v: 1, type: 'loadPaths', paths: [...paths], index: Math.min(next, paths.length - 1), play: kept === undefined && !ended && current.status === 'playing' }] : []
  if (ended) return [...commands, { v: 1, type: 'stop' }]
  return commands
}
