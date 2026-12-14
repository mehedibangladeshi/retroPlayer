import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { join, resolve } from 'node:path'
import { app, type BrowserWindow } from 'electron'
import { IPC } from '@shared/api'
import { PROTOCOL_VERSION, type Command, type EngineEvent } from '@shared/protocol'
import { SOUNDS } from '@shared/sounds'
import { LineSplitter, receiveEventLine } from './ndjson'
import { lyricsCache } from '@shared/lyrics'
import { wantsEvent } from './eventFanout'
import { readLyricsSidecars, saveLyricsSidecar } from './lyricsSidecar'
import type { LyricsEvent } from '@shared/protocol'

const BACKOFF_MIN_MS = 500
const BACKOFF_MAX_MS = 8000
const STABLE_UPTIME_MS = 10_000
const KILL_AFTER_MS = 1000

// Packaged builds ship the release sidecar in resources/ (electron-builder extraResources);
// dev uses the debug build next to the repo's app/ folder.
function sidecarPath(): string {
  const exe = 'engine-sidecar' + (process.platform === 'win32' ? '.exe' : '')
  if (process.env.RETRO_SIDECAR) return process.env.RETRO_SIDECAR
  if (app.isPackaged) return join(process.resourcesPath, exe)
  return resolve(app.getAppPath(), '../engine/target/debug', exe)
}

// Key sounds: packaged builds ship them in resources/sounds (extraResources); dev reads the repo's assets/audio.
function soundPath(file: string): string {
  return app.isPackaged ? join(process.resourcesPath, 'sounds', file) : resolve(app.getAppPath(), '../assets/audio', file)
}

export class Sidecar {
  private child: ChildProcessWithoutNullStreams | null = null
  private quitting = false
  private backoff = BACKOFF_MIN_MS
  private restartTimer: NodeJS.Timeout | null = null
  private lyrics = lyricsCache()
  private lyricsRevision = 0
  private lastState: EngineEvent | null = null
  private soundVolume: number | null = null // key-sound volume to re-apply on every (re)start

  private lastPlaylist: EngineEvent | null = null
  private lastArtwork: EngineEvent | null = null
  private lastOptions: EngineEvent | null = null

  constructor(
    private readonly getWindows: () => BrowserWindow[],
    /** Return false to keep an event from the windows. */
    private readonly onEvent?: (evt: EngineEvent) => boolean | void
  ) {}

  start(): void {
    if (this.quitting || this.child) return
    const path = sidecarPath()
    const startedAt = Date.now()
    let handled = false
    const onDown = (message: string): void => {
      if (handled) return
      handled = true
      this.child = null
      if (this.quitting) return
      if (Date.now() - startedAt >= STABLE_UPTIME_MS) this.backoff = BACKOFF_MIN_MS
      this.emit({ v: PROTOCOL_VERSION, type: 'error', code: 'engine_crashed', message })
      this.lyrics.clear()
      this.lyricsRevision++
      this.lastState = null
      // The restarted engine has no album, so tell the windows to drop theirs.
      if (this.lastPlaylist) {
        this.lastPlaylist = null
        this.emit({ v: PROTOCOL_VERSION, type: 'playlist', album: null })
      }
      // The restarted engine has sent no art, so clear a cover the windows still show.
      if (this.lastArtwork?.type === 'artwork' && this.lastArtwork.cover !== null) this.emit({ v: PROTOCOL_VERSION, type: 'artwork', cover: null })
      this.lastArtwork = null
      this.restartTimer = setTimeout(() => {
        this.restartTimer = null
        this.start()
      }, this.backoff)
      this.backoff = Math.min(this.backoff * 2, BACKOFF_MAX_MS)
    }

    let child: ChildProcessWithoutNullStreams
    try {
      child = spawn(path, [], { stdio: 'pipe', shell: false })
    } catch (err) {
      onDown(`engine failed to start: ${String(err)}`)
      return
    }
    this.child = child

    const splitter = new LineSplitter()
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      for (const line of splitter.push(chunk)) receiveEventLine(line, evt => {
        if (evt.type === 'lyrics') {
          this.receiveLyrics(evt)
          return
        }
        if (evt.type === 'state') this.lastState = evt
        if (evt.type === 'playlist') this.lastPlaylist = evt
        if (evt.type === 'artwork') this.lastArtwork = evt
        this.emit(evt)
      })
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      for (const l of chunk.split('\n')) if (l.trim()) console.error('[engine]', l)
    })
    child.stdin.on('error', () => {
      /* EPIPE when the engine died; handled by exit */
    })
    child.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') {
        onDown(`engine binary not found at ${path}` + (app.isPackaged ? '' : ' — run `cargo build -p engine-sidecar`'))
      } else {
        onDown(`engine failed to run: ${err.message}`)
      }
    })
    child.on('exit', (code, signal) => {
      onDown(`engine exited unexpectedly (${signal ? `signal ${signal}` : `exit code ${String(code)}`})`)
    })
    // Every (re)started engine needs the key sounds; stdin buffers these until it reads them.
    for (const [name, file] of Object.entries(SOUNDS)) this.send({ v: PROTOCOL_VERSION, type: 'loadSound', name, path: soundPath(file) })
    if (this.soundVolume !== null) this.send({ v: PROTOCOL_VERSION, type: 'setSoundVolume', volume: this.soundVolume })
  }

  send(cmd: Command): void {
    if (!this.child || !this.child.stdin.writable) {
      console.warn('[main] engine not running; dropping command', cmd.type)
      return
    }
    // The engine's fields are integers: round here (TS owns the units); an absolute seek can't go below 0.
    const c = cmd.type === 'seek' ? { ...cmd, positionMs: Math.max(0, Math.round(cmd.positionMs)) } : cmd.type === 'seekRelative' ? { ...cmd, deltaMs: Math.round(cmd.deltaMs) } : cmd
    this.child.stdin.write(JSON.stringify(c) + '\n')
  }

  currentTrackPath(): string | null {
    return this.lastState?.type === 'state' ? this.lastState.trackInfo?.path ?? null : null
  }

  setSoundVolume(volume: number): void {
    this.soundVolume = volume
    this.send({ v: PROTOCOL_VERSION, type: 'setSoundVolume', volume })
  }

  private receiveLyrics(evt: LyricsEvent): void {
    if (!this.lyrics.accept(evt)) return
    const revision = ++this.lyricsRevision
    // Establish the load synchronously. Disk results and embedded tags cannot establish identity.
    if (evt.lyrics.kind === 'none') this.emit(evt)
    void readLyricsSidecars(evt.path, evt.lyrics).then(lyrics => {
      if (revision !== this.lyricsRevision) return
      const merged = { ...evt, lyrics }
      if (this.lyrics.accept(merged)) this.emit(merged)
    }).catch(error => console.warn('[main] cannot read lyrics sidecar', error))
  }

  async saveLyrics(text: unknown): Promise<void> {
    const current = this.lyrics.current()
    const path = this.currentTrackPath()
    if (!path || current?.path !== path) throw new Error('Wait for the current track to load before saving lyrics.')
    const lyrics = await saveLyricsSidecar(path, text)
    const latest = this.lyrics.current()
    // A save may finish after the song changes. Keep the file, but never publish it as the new song.
    if (latest?.path !== path || latest.loadId !== current.loadId) return
    this.lyricsRevision++
    const updated = { ...current, lyrics }
    if (this.lyrics.accept(updated)) this.emit(updated)
  }

  /** Re-send the cached state and playlist to one window (e.g. after a renderer reload). */
  resendState(win: BrowserWindow): void {
    for (const evt of [this.lastState, this.lastPlaylist, this.lastArtwork, this.lastOptions, ...this.lyrics.replay()]) if (evt) this.sendTo(win, evt)
  }

  stop(): void {
    this.quitting = true
    if (this.restartTimer) clearTimeout(this.restartTimer)
    const child = this.child
    if (!child) return
    child.stdin.end()
    const t = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    }, KILL_AFTER_MS)
    child.once('exit', () => clearTimeout(t))
  }

  private emit(evt: EngineEvent): void {
    if (this.onEvent?.(evt) === false) return
    if (evt.type === 'options') this.lastOptions = evt // replayed to a window that opens or reloads later
    for (const win of this.getWindows()) {
      // Hidden or minimized windows cannot show the 20 Hz position/levels stream, so skip it there.
      if (!wantsEvent(evt.type, { visible: win.isVisible(), minimized: win.isMinimized() })) continue
      this.sendTo(win, evt)
    }
  }

  private sendTo(win: BrowserWindow, evt: EngineEvent): void {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(IPC.event, evt)
  }
}
