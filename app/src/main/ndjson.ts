import { MAX_LOAD_PATHS, PROTOCOL_VERSION, SUPPORTED_EXTENSIONS, type EngineEvent } from '@shared/protocol'
import { SOUNDS } from '@shared/sounds'

const EVENT_TYPES = new Set(['state', 'position', 'ended', 'error', 'playlist', 'albumInfo', 'pathsInfo', 'artwork', 'options', 'levels', 'lyrics'])

/** Splits a byte/text stream into lines, buffering partial chunks. Empty lines are ignored. */
export class LineSplitter {
  private buf = ''
  push(chunk: string): string[] {
    this.buf += chunk
    const parts = this.buf.split('\n')
    this.buf = parts.pop() ?? ''
    return parts.map((l) => l.trim()).filter((l) => l.length > 0)
  }
}

/** Parses one NDJSON line into an engine event; returns null (after logging) if malformed. */
export function parseEvent(line: string): EngineEvent | null {
  try {
    const obj: unknown = JSON.parse(line)
    if (typeof obj === 'object' && obj !== null) {
      const o = obj as { v?: unknown; type?: unknown }
      if (o.v === PROTOCOL_VERSION && typeof o.type === 'string' && EVENT_TYPES.has(o.type)) {
        return obj as EngineEvent
      }
    }
    console.error('[engine] dropped message with missing/invalid v or type:', line)
  } catch {
    console.error('[engine] dropped non-JSON line:', line)
  }
  return null
}

// Commands the renderer may send. `loadSound` is main-process only, so it is not listed.
const COMMAND_TYPES = new Set(['load', 'play', 'pause', 'stop', 'seek', 'seekRelative', 'playSound', 'stopSound', 'scanAlbum', 'scanPaths', 'loadAlbum', 'loadPaths', 'playIndex', 'setVolume', 'setLoop', 'setShuffle', 'setBoost', 'next', 'previous'])

/** True if the path ends in a supported audio extension (case-insensitive). */
function hasSupportedExtension(path: string): boolean {
  const dot = path.lastIndexOf('.')
  if (dot < 0) return false
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(path.slice(dot + 1).toLowerCase())
}

/** Light validation of a renderer-supplied command. */
export function isValidCommand(x: unknown): boolean {
  if (typeof x !== 'object' || x === null) return false
  const c = x as Record<string, unknown>
  if (c.v !== PROTOCOL_VERSION || typeof c.type !== 'string' || !COMMAND_TYPES.has(c.type)) return false
  if (c.type === 'load') return typeof c.path === 'string' && hasSupportedExtension(c.path)
  if (c.type === 'scanAlbum') return typeof c.path === 'string'
  if (c.type === 'loadAlbum') return typeof c.path === 'string' && c.path.length > 0
  if (c.type === 'loadPaths' || c.type === 'scanPaths') {
    // Unplayable entries are the engine's to skip and report; only the shape is checked here.
    const ok = Array.isArray(c.paths) && (c.type === 'scanPaths' || c.paths.length > 0) && c.paths.length <= MAX_LOAD_PATHS && c.paths.every((p) => typeof p === 'string' && p.length > 0)
    if (c.type === 'scanPaths') return ok
    return ok && (c.index === undefined || (Number.isInteger(c.index) && (c.index as number) >= 0)) && (c.play === undefined || typeof c.play === 'boolean') && (c.keepPlaying === undefined || typeof c.keepPlaying === 'boolean')
  }
  if (c.type === 'playIndex') return Number.isInteger(c.index) && (c.index as number) >= 0
  if (c.type === 'setVolume') return typeof c.volume === 'number' && Number.isFinite(c.volume)
  if (c.type === 'setBoost') return typeof c.boostDb === 'number' && Number.isFinite(c.boostDb)
  if (c.type === 'setLoop' || c.type === 'setShuffle') return typeof c.on === 'boolean'
  if (c.type === 'seek') return typeof c.positionMs === 'number' && Number.isFinite(c.positionMs)
  if (c.type === 'seekRelative') return typeof c.deltaMs === 'number' && Number.isFinite(c.deltaMs)
  if (c.type === 'playSound' || c.type === 'stopSound') {
    if (c.type === 'playSound' && c.loop !== undefined && typeof c.loop !== 'boolean') return false
    return typeof c.name === 'string' && Object.hasOwn(SOUNDS, c.name)
  }
  return true
}
