// Mirrors docs/PROTOCOL.md (source of truth) and the Rust types in engine/crates/engine-sidecar. Change PROTOCOL.md first.
export const PROTOCOL_VERSION = 1 as const
export type Status = 'empty' | 'stopped' | 'playing' | 'paused'
export interface TrackInfo { title: string; path: string; codec: string; sampleRate: number; channels: number }
export interface AlbumTrack { path: string; title: string; artist: string | null; trackNo: number | null; durationMs: number | null }
export interface Album { dir: string; title: string | null; artist: string | null; year: string | null; cover: string | null /* data:<mime>;base64,... */; tracks: AlbumTrack[] }
export type ErrorCode = 'unsupported_format' | 'file_not_found' | 'no_output_device' | 'decode_error' | 'invalid_state' | 'bad_message' | 'internal' | 'engine_crashed'
type V = { v: typeof PROTOCOL_VERSION }
export type Command = V & ({ type: 'load'; path: string } | { type: 'play' } | { type: 'pause' } | { type: 'stop' } | { type: 'unload' } | { type: 'seek'; positionMs: number } | { type: 'seekRelative'; deltaMs: number } | { type: 'loadSound'; name: string; path: string } | { type: 'playSound'; name: string; loop?: boolean } | { type: 'stopSound'; name: string } | { type: 'setSoundVolume'; volume: number } | { type: 'scanAlbum'; path: string } | { type: 'scanPaths'; paths: string[] } | { type: 'loadAlbum'; path: string; index?: number; play?: boolean } | { type: 'loadPaths'; paths: string[]; index?: number; play?: boolean; keepPlaying?: boolean } | { type: 'playIndex'; index: number } | { type: 'setVolume'; volume: number } | { type: 'setLoop'; on: boolean } | { type: 'setShuffle'; on: boolean } | { type: 'setBoost'; boostDb: number } | { type: 'next' } | { type: 'previous' })
export type Lyrics = { kind: 'none' } | { kind: 'plain'; text: string } | { kind: 'timed'; cues: { positionMs: number; text: string }[] }
export type LyricsEvent = V & { type: 'lyrics'; path: string; loadId: number; lyrics: Lyrics }
export type EngineEvent = LyricsEvent | V & ({ type: 'state'; status: Status; positionMs: number; durationMs: number | null; trackInfo: TrackInfo | null } | { type: 'position'; positionMs: number; underruns: number } | { type: 'ended' } | { type: 'error'; code: ErrorCode; message: string } | { type: 'playlist'; album: Album | null; skipped?: string[] } | { type: 'albumInfo'; path: string; album: Album | null } | { type: 'pathsInfo'; paths: string[]; tracks: AlbumTrack[]; skipped?: string[] } | { type: 'artwork'; cover: string | null } | { type: 'options'; volume: number; loop: boolean; shuffle: boolean; boostDb: number } | { type: 'levels'; rms: number; peak: number; bands: number[]; wave: number[] })
/** Most entries one `loadPaths` may carry (the engine's MAX_PATHS). */
export const MAX_LOAD_PATHS = 10_000
export const SUPPORTED_EXTENSIONS = ['flac', 'wav', 'mp3', 'm4a', 'aac', 'ogg', 'oga'] as const
