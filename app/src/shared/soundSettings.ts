// Key-sound settings: the renderer sets them, main validates, stores and sends them to the engine.
export interface SoundSettings { enabled: boolean; volume: number }

export const DEFAULT_SOUND: SoundSettings = { enabled: true, volume: 1 }

/** Valid settings with the volume clamped to 0..1, or undefined for anything else (callers then ignore it). */
export function parseSoundSettings(v: unknown): SoundSettings | undefined {
  const s = v as Record<string, unknown> | null
  if (typeof s !== 'object' || s === null || typeof s.enabled !== 'boolean' || typeof s.volume !== 'number' || !Number.isFinite(s.volume)) return undefined
  return { enabled: s.enabled, volume: Math.min(1, Math.max(0, s.volume)) }
}

/** What the engine gets: silence when the sounds are off. */
export const engineSoundVolume = (s: SoundSettings): number => (s.enabled ? s.volume : 0)
