import { parseLyricsTheme } from '@shared/lyricsTheme'
import type { FlapState } from '@shared/jFlap'
import type { RackFile } from './rack'

/** Per-album save for the lyrics page; unlike J-Flap's palette it needs no open J-Flap, only a rack album. */
export function saveLyricsTheme(file: RackFile, state: FlapState, authorized: boolean, value: unknown): RackFile {
  if (!authorized || !state.eligible || !value || typeof value !== 'object') throw Error('Lyrics theme is not available for this album')
  const arg = value as Record<string, unknown>
  const entry = file.entries.find(e => e.dir === state.dir)
  if (!entry || arg.dir !== state.dir || arg.revision !== state.revision) throw Error('Album changed; reopen the palette')
  const theme = parseLyricsTheme(arg.theme)
  if (arg.theme !== null && !theme) throw Error('Choose six colours in #rrggbb format')
  const custom = { ...entry.custom }
  if (theme) custom.lyricsTheme = theme
  else delete custom.lyricsTheme
  return { ...file, entries: file.entries.map(e => e === entry ? { ...e, custom } : e) }
}
