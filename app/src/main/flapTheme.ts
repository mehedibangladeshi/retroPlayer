import { parseFlapTheme } from '@shared/flapTheme'
import type { FlapState } from '@shared/jFlap'
import type { RackFile } from './rack'

export function saveFlapTheme(file: RackFile, state: FlapState, authorized: boolean, value: unknown): RackFile {
  if (!authorized || !state.open || !state.eligible || !value || typeof value !== 'object') throw Error('J-Flap is no longer available')
  const arg = value as Record<string, unknown>
  const entry = file.entries.find(e => e.dir === state.dir)
  if (!entry || arg.dir !== state.dir || arg.revision !== state.revision) throw Error('Album changed; reopen the palette')
  const theme = parseFlapTheme(arg.theme)
  if (arg.theme !== null && !theme) throw Error('Choose background and text colours in #rrggbb format that are not too low to read')
  const custom = { ...entry.custom }
  if (theme) custom.flapTheme = theme
  else delete custom.flapTheme
  return { ...file, entries: file.entries.map(e => e === entry ? { ...e, custom } : e) }
}
