import { accentColour } from '@shared/jFlapAccent'
import type { FlapState } from '@shared/jFlap'
import type { RackFile } from './rack'

/** Field-scoped update; a null choice restores automatic cover sampling. */
export function saveFlapAccent(file: RackFile, state: FlapState, authorized: boolean, value: unknown): RackFile {
  if (!authorized || !state.open || !state.eligible || !value || typeof value !== 'object') throw Error('J-Flap is no longer available')
  const arg = value as Record<string, unknown>
  const entry = file.entries.find(e => e.dir === state.dir)
  if (!entry || arg.dir !== state.dir || arg.revision !== state.revision) throw Error('Album changed; reopen the palette')
  const colour = accentColour(arg.colour)
  if (arg.colour !== null && !colour) throw Error('Choose a colour in #rrggbb format')
  const custom = { ...entry.custom }
  if (colour) custom.accent = colour
  else delete custom.accent
  return { ...file, entries: file.entries.map(e => e === entry ? { ...e, custom } : e) }
}
