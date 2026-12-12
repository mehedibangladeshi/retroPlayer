import { MAX_LOAD_PATHS, PROTOCOL_VERSION, SUPPORTED_EXTENSIONS, type EngineEvent } from '@shared/protocol'
import { SOUNDS } from '@shared/sounds'
import { isAbsolute } from 'node:path'
import { isLyricsEvent } from '@shared/lyrics'

const EVENT_TYPES = new Set(['state', 'position', 'ended', 'error', 'playlist', 'albumInfo', 'pathsInfo', 'artwork', 'options', 'levels', 'lyrics'])

/** Splits a byte/text stream into lines, buffering partial chunks. Empty lines are ignored. */
export class LineSplitter {
  private buf = ''
  private bytes = 0
  private dropping = false
  push(chunk: string): string[] {
    const lines: string[] = []
    let start = 0
    while (start < chunk.length) {
      const end = chunk.indexOf('\n', start)
      if (!this.dropping) {
        const part = chunk.slice(start, end < 0 ? undefined : end)
        this.bytes += Buffer.byteLength(part, 'utf8')
        if (this.bytes > 16 * 1024 * 1024) { this.buf = ''; this.dropping = true }
        else this.buf += part
      }
      if (end < 0) break
      if (!this.dropping && this.buf.trim()) lines.push(this.buf.trim())
      this.buf = ''
      this.bytes = 0
      this.dropping = false
      start = end + 1
    }
    return lines
  }
}

/** Parses one NDJSON line into an engine event; returns null (after logging) if malformed. */
export function parseEvent(line: string): EngineEvent | null {
  try {
    const obj: unknown = JSON.parse(line)
    if (typeof obj === 'object' && obj !== null) {
      const o = obj as { v?: unknown; type?: unknown }
      if (o.v === PROTOCOL_VERSION && typeof o.type === 'string' && EVENT_TYPES.has(o.type) && (o.type !== 'lyrics' || isLyricsEvent(obj))) {
        return obj as EngineEvent
      }
    }
    console.error('[engine] dropped message with missing/invalid v or type:', line)
  } catch {
    console.error('[engine] dropped non-JSON line:', line)
  }
  return null
}

/** A bad payload or receiver must not escape EventEmitter's stdout data handler. */
export function receiveEventLine(line: string, receive: (event: EngineEvent) => void): void {
  try {
    const event = parseEvent(line)
    if (event) receive(event)
  } catch (error) { console.error('[engine] dropped event:', error) }
}

// Commands the renderer may send. `loadSound` is main-process only, so it is not listed.
const COMMAND_TYPES = new Set(['load', 'play', 'pause', 'stop', 'unload', 'seek', 'seekRelative', 'playSound', 'stopSound', 'scanAlbum', 'scanPaths', 'loadAlbum', 'loadPaths', 'playIndex', 'setVolume', 'setSoundVolume', 'setLoop', 'setShuffle', 'setBoost', 'next', 'previous'])
const validIndex = (index: unknown): boolean => Number.isSafeInteger(index) && (index as number) >= 0 && (index as number) < 1_000_000
// Bound renderer requests to one day; the engine still clamps to the actual track duration.
const validSeek = (ms: unknown): ms is number => Number.isSafeInteger(ms) && Math.abs(ms as number) <= 86_400_000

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
  if (c.type === 'load') return typeof c.path === 'string' && isAbsolute(c.path) && hasSupportedExtension(c.path)
  if (c.type === 'scanAlbum' || c.type === 'loadAlbum') return typeof c.path === 'string' && isAbsolute(c.path) && (c.type !== 'loadAlbum' || c.index === undefined || validIndex(c.index))
  if (c.type === 'loadPaths' || c.type === 'scanPaths') {
    // Unplayable entries are the engine's to skip and report; only the shape is checked here.
    const ok = Array.isArray(c.paths) && (c.type === 'scanPaths' || c.paths.length > 0) && c.paths.length <= MAX_LOAD_PATHS && c.paths.every((p) => typeof p === 'string' && p.length > 0 && isAbsolute(p))
    if (c.type === 'scanPaths') return ok
    return ok && (c.index === undefined || validIndex(c.index)) && (c.play === undefined || typeof c.play === 'boolean') && (c.keepPlaying === undefined || typeof c.keepPlaying === 'boolean')
  }
  if (c.type === 'playIndex') return validIndex(c.index)
  if (c.type === 'setVolume' || c.type === 'setSoundVolume') return typeof c.volume === 'number' && Number.isFinite(c.volume)
  if (c.type === 'setBoost') return typeof c.boostDb === 'number' && Number.isFinite(c.boostDb)
  if (c.type === 'setLoop' || c.type === 'setShuffle') return typeof c.on === 'boolean'
  if (c.type === 'seek') return validSeek(c.positionMs) && c.positionMs >= 0
  if (c.type === 'seekRelative') return validSeek(c.deltaMs)
  if (c.type === 'playSound' || c.type === 'stopSound') {
    if (c.type === 'playSound' && c.loop !== undefined && typeof c.loop !== 'boolean') return false
    return typeof c.name === 'string' && Object.hasOwn(SOUNDS, c.name)
  }
  return true
}
