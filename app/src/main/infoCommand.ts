import { PROTOCOL_VERSION, type Command } from '@shared/protocol'
import { SOUNDS } from '@shared/sounds'

/** Info dialogs can preview registered sounds. Returns a command rebuilt from validated fields only, or null. */
export function infoCommand(cmd: unknown): Extract<Command, { type: 'playSound' }> | null {
  if (typeof cmd !== 'object' || cmd === null) return null
  const { v, type, name, loop } = cmd as Record<string, unknown>
  if (v !== PROTOCOL_VERSION || type !== 'playSound' || typeof name !== 'string' || !Object.hasOwn(SOUNDS, name)) return null
  if (loop === undefined) return { v: PROTOCOL_VERSION, type: 'playSound', name }
  return typeof loop === 'boolean' ? { v: PROTOCOL_VERSION, type: 'playSound', name, loop } : null
}
