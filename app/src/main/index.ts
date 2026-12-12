import { openInfoWindow, infoWindows } from './aboutWindow'
import { DEFAULT_SOUND, engineSoundVolume, parseSoundSettings } from '@shared/soundSettings'
import { saveFlapAccent } from './jFlapAccent'
import { saveFlapTheme } from './flapTheme'
import { saveLyricsTheme } from './lyricsTheme'
import { parseLyricsTheme } from '@shared/lyricsTheme'
import { parseFlapTheme } from '@shared/flapTheme'
import { oneShot, showsWithFocus } from './showFocus'
import { launchGate } from './launchGate'
import { editMenu } from './editMenu'
import { parseLyricsSize } from '@shared/lyricsSize'
import { parseFlapTextSize } from '@shared/flapTextSize'
import { canRevealFlap, editPlayingAlbum, parseFlapMove, resetPlayer } from './waveTwo'
import { imageDataCache } from './imageDataCache'
import { sweepImages } from './sweepImages'
import { writeRack } from './writeRack'
import { atomicFile } from './atomicFile'
import { imagePickOptions, pickerDir } from './pickerDir'
import { readLyricsFile } from './lyricsSidecar'
import { LYRICS_IPC } from '@shared/lyricsFile'
import { albumAccent, coverColours } from '@shared/jFlapAccent'
import { centreCrop, flapImages, saveFlapImage, validateFlapImage } from './jFlapImage'
import { FLAP_IMAGE_NAME, MAX_IMAGE_BYTES, storedImageCrop } from '@shared/jFlapImage'
import { flapVisiblePages, flapWidthAt } from '@shared/jFlap'
import { flapBounds, flapGroupNudge, flapSession, moveFlapPage, saveFlapText } from './jFlap'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { lockHeightAfterResize } from './resizeEnd'
import { dirname, join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, screen, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { IPC, parseVisualizerMode, type AlbumEditState, type EditSection } from '@shared/api'
import { MIXTAPE_EDIT_IPC, type MixtapeRowEdit } from '@shared/api'
import { blocksMixtapePlayback, editPlaybackCommands, missingMixtapePaths, type EditPlayback } from './mixtapeEdit'
import { ALBUM, PLAYLIST, POWER, RACK, WINDOW } from '@shared/layout'
import { SUPPORTED_EXTENSIONS, type Album, type Command } from '@shared/protocol'
import { SHADE } from '@shared/shade'
import { bodyAspect, chromeBarPx, wholeAspect } from '@shared/chrome'
import { clampInto, expandedAt, shadedBounds } from './shade'
import { canLock, grabOffsets, isJump, jumpConfirmed, lockedResize, placeGroup, restoreLocked } from './lock'
import { DEFAULT_DOCKS, dockWithout, fillGaps, resetRects, fitGroup, groupResize, inferDocks, layout, overlaps, snap, snapResize, subtree, type Docks, type Rect, type SizeRule } from './dock'
import { x11Relaunch } from './platform'
import { isValidCommand } from './ndjson'
import { contextMenu, setHidden } from './contextMenu'
import { loadSettings, saveSettings, type WindowState } from './settings'
import { AWAITING, optionsCommands, optionsStep } from './options'
import { pendingAfterPlaylist, resetStep, restoreCommands, restoreStep, shouldSaveSession, type Session } from './session'
import { foldAlbumProgress } from './albumDone'
import { FREE_MIN_COMP, freeMinWindow } from '@shared/freeMin'
import { clampToLimits, defaultPlayerHeight, displayLimits, fitsWorkArea, fitSize, initialHeight, limitsFor, proportional, type Limits } from './windowSize'
import { Sidecar } from './sidecar'
import { clear, editAlbum, missingRackFolder, parseAlbumCustom, spineText, rackPlayCommands, record, remove, reorder, resumePlan, setSort, view, type RackFile } from './rack'
import { MixtapeStore } from './mixtapeStore'
import { mixtapeAlbum, mixtapePageDir, mixtapePreview, playingMixtapeAlbum, playlistTrackPath, mixtapePlayCommands, removeMixtape, skippedNotice, syncMixtapeRack } from './mixtapes'
import { coverTooLarge, editBounds, editState, mergeCover, planClearCover, planCoverOnly, planSave, type PendingCover, type SavePlan } from './albumEdit'
import { AlbumArtwork } from './albumArtwork'
import { loadRack, makeSpine, saveRack } from './rackStore'
import { dirArg, dirsArg, indexArg, rackMenuTemplate } from './rackIpc'
import { scanWaiter } from './rackTracks'
import { IMPORT_BUSY, IMPORT_STALLED, importMessage, scanInOrder, SYMLINK_ROOT, walkAlbums } from './albumWalk'
import { DOUBLE_CLICK_FALLBACK_MS, readDoubleClickMs } from './dblclick'
// Bundled into out/ by electron-vite; packaged builds also get it as the .icns/.ico via electron-builder.
import icon from '../../build/icon.png?asset'

// Both native imports and renderer-decoded WebP use the same main-owned bounds and crop pipeline.
function processFlapImage(image: Electron.NativeImage) {
  const size = image.getSize()
  validateFlapImage('image.jpg', 1, size)
  // Retain a bounded full source, with crop coordinates in its pixel space for ticket 08.
  if (Math.max(size.width, size.height) > 2000) image = image.resize(size.width >= size.height ? { width: 2000, quality: 'best' } : { height: 2000, quality: 'best' })
  const source = image.toJPEG(90)
  const crop = centreCrop(image.getSize())
  let square = image.crop(crop)
  if (crop.width > 1000) square = square.resize({ width: 1000, height: 1000, quality: 'best' })
  return { source, crop, size: image.getSize(), jpeg: square.toJPEG(90) }
}

let win: BrowserWindow | null = null
let quitting = false
// "Satellite" windows (playlist, album art, cassette rack, power deck): frameless, open with the player, hidden instead of closed, hidden while the player is minimized.
interface Satellite {
  hash: 'playlist' | 'album' | 'rack' | 'power' | 'jflap' // also its id in the dock graph (the player is 'player')
  title: string
  aspect: number // its design shape (for a bar window, its body's: width / (height - extraH)): the first-open size, and kept on resize unless `free`
  extraH: number // fixed DIP height of its title bar, outside `aspect` (album, power); 0 for the others
  free: boolean // resized in width and height independently (playlist, rack); the others keep their aspect
  freeMin?: { width: number; height: number } // a free window's smallest size (shared/freeMin.ts)
  designH: number // its design height: caps its max height (windowSize.ts heightRange)
  // Size limits from the work area of the display it is on (applyLimits); set when it is created.
  minWidth: number
  minHeight: number
  maxWidth: number
  maxHeight: number
  key: 'playlistWindow' | 'albumWindow' | 'rackWindow' | 'powerWindow' | null
  win: BrowserWindow | null
  wanted: boolean
  shaded: boolean // rolled up to its top bar
  expanded: Rect | null // bounds to restore on unshade
  timer?: NodeJS.Timeout
}
const UNSET: Limits = { minWidth: 0, minHeight: 0, maxWidth: 0, maxHeight: 0 }
const PL_ASPECT = PLAYLIST.WINDOW.w / PLAYLIST.WINDOW.h
const RK_ASPECT = RACK.WINDOW.w / RACK.WINDOW.h
const PD_ASPECT = POWER.WINDOW.w / POWER.WINDOW.h
const playlist: Satellite = {
  hash: 'playlist', title: 'Cassette Player: Playlist', aspect: PL_ASPECT, extraH: 0, free: true, freeMin: freeMinWindow(FREE_MIN_COMP.playlist), designH: PLAYLIST.WINDOW.h, ...UNSET, key: 'playlistWindow', win: null, wanted: false, shaded: false, expanded: null
}
const album: Satellite = {
  hash: 'album', title: 'Cassette Player: Album', aspect: bodyAspect(ALBUM.WINDOW.w, ALBUM.WINDOW.h, SHADE.album.barH), extraH: chromeBarPx(SHADE.album.barH), free: false, designH: ALBUM.WINDOW.h, ...UNSET, key: 'albumWindow', win: null, wanted: false, shaded: false, expanded: null
}
const rack: Satellite = {
  hash: 'rack', title: 'Cassette Player: Cassette Rack', aspect: RK_ASPECT, extraH: 0, free: true, freeMin: freeMinWindow(FREE_MIN_COMP.rack), designH: RACK.WINDOW.h, ...UNSET, key: 'rackWindow', win: null, wanted: false, shaded: false, expanded: null
}
const power: Satellite = {
  hash: 'power', title: 'Cassette Player: Power Deck', aspect: bodyAspect(POWER.WINDOW.w, POWER.WINDOW.h, SHADE.power.barH), extraH: chromeBarPx(SHADE.power.barH), free: false, designH: POWER.WINDOW.h, ...UNSET, key: 'powerWindow', win: null, wanted: false, shaded: false, expanded: null
}
const jflap: Satellite = {
  hash: 'jflap', title: 'Cassette Player: J-Flap', aspect: 1, extraH: 0, free: true, designH: 828,
  minWidth: 1, minHeight: 1, maxWidth: 10000, maxHeight: 10000,
  // No independent saved bounds: the album owns this window's geometry.
  key: null, win: null, wanted: false, shaded: false, expanded: null
}
const satellites = [playlist, album, rack, power, jflap]
const ordinarySatellites = [playlist, album, rack, power]
const flap = flapSession()
let flapAnchor: Rect | undefined
let flapReducedMotion = false
let flapResizeTimer: ReturnType<typeof setInterval> | undefined
let flapHideTimer: ReturnType<typeof setTimeout> | undefined
let flapResizeTarget: Rect | undefined
function cancelFlapResize(): void {
  clearInterval(flapResizeTimer)
  flapResizeTimer = undefined
  flapResizeTarget = undefined
}
function sizeFlap(at: Rect, animate = false): void {
  if (!live(jflap.win)) return
  if (flapResizeTimer && flapResizeTarget && sameRect(at, flapResizeTarget)) return
  cancelFlapResize()
  const w = jflap.win
  const from = w.getBounds()
  if (!animate || flapReducedMotion || !w.isVisible() || from.height !== at.height) {
    if (!sameRect(at, from)) resizeFixed(w, at, [1, 1], false)
    return
  }
  flapResizeTarget = at
  const started = Date.now()
  flapResizeTimer = setInterval(() => {
    if (!live(w)) { cancelFlapResize(); return }
    const elapsed = Date.now() - started
    resizeFixed(w, { ...at, width: flapWidthAt(from.width, at.width, elapsed) }, [1, 1], false)
    if (elapsed >= 600) cancelFlapResize()
  }, 16)
}
const flapImageDir = (): string => join(app.getPath('userData'), 'jflap')
const imageData = imageDataCache()
const images = flapImages(() => flapState())
// Only main decodes the effective cover. Cache the bounded sample across position/UI events.
let accentCover: string | null = null
let sampledCover: string | null = null
let coverSwatches: string[] = []
function sampleAccent(cover: string | null): string[] {
  if (cover === sampledCover) return coverSwatches
  sampledCover = cover
  coverSwatches = []
  if (cover) {
    try {
      const image = nativeImage.createFromDataURL(cover)
      if (!image.isEmpty()) {
        const bitmap = image.resize({ width: 96, height: 96, quality: 'best' }).toBitmap()
        // nativeImage bitmap is BGRA on supported little-endian desktop platforms.
        const rgba = new Uint8Array(bitmap.length)
        for (let i = 0; i < bitmap.length; i += 4) {
          const alpha = bitmap[i + 3]
          rgba[i] = alpha ? Math.min(255, Math.round(bitmap[i + 2] * 255 / alpha)) : 0
          rgba[i + 1] = alpha ? Math.min(255, Math.round(bitmap[i + 1] * 255 / alpha)) : 0
          rgba[i + 2] = alpha ? Math.min(255, Math.round(bitmap[i] * 255 / alpha)) : 0
          rgba[i + 3] = alpha
        }
        coverSwatches = coverColours(rgba)
      }
    } catch { /* Unreadable covers use the approved fallback. */ }
  }
  return coverSwatches
}
function flapState() {
  const state = flap.state()
  const custom = rackFile.entries.find(e => e.dir === state.dir)?.custom
  const explicit = custom?.accent
  const swatches = sampleAccent(state.dir !== null && state.dir === nowPlaying ? customCover(state.dir) ?? accentCover : null)
  return { ...state, accent: albumAccent(explicit, swatches), coverSwatches: swatches, accentAutomatic: !explicit, flapTheme: parseFlapTheme(custom?.flapTheme), lyricsTheme: parseLyricsTheme(custom?.lyricsTheme), pages: custom?.pages?.map(page => {
    if (page.type !== 'image') return page
    const dataUrl = imageData(flapImageDir(), page.image)
    return { ...page, dataUrl }
  }) ?? [] }
}
function pushFlap(): void {
  for (const w of [album.win, jflap.win]) if (live(w)) w.webContents.send(IPC.jFlapChanged, flapState())
}
function foldFlap(focus = false, message: string | null = null): void {
  const visible = flapVisiblePages(flap.state().open, flapState().pages.length, flap.state().reveal)
  clearTimeout(flapHideTimer)
  cancelFlapResize()
  images.discard()
  flap.fold(message)
  jflap.wanted = false
  if (live(jflap.win)) {
    const w = jflap.win
    // Explicit folds play the reverse hinges; owner hide/shade still hides immediately.
    if (focus && !message && !flapReducedMotion && w.isVisible()) {
      // The window keeps its full width while the hinges fold; shrinking it on its own clock raced them (and left the accent bar).
      flapHideTimer = setTimeout(() => { cancelFlapResize(); if (live(w) && !flap.state().open) hideSatellite(w) }, 500 + Math.max(0, visible - 1) * 300)
    } else hideSatellite(w)
  }
  pushFlap()
  if (focus && live(album.win) && album.win.isVisible() && !album.shaded) {
    album.win.focus()
    album.win.webContents.send(IPC.jFlapFocus)
  }
}
function targetFlap(): void {
  const before = flap.state()
  const dir = mixtapePageDir(nowPlaying, playingTrackPath)
  flap.target(dir, dir !== null && rackFile.entries.some((e) => e.dir === dir))
  const after = flap.state()
  if (before.revision === after.revision) return
  images.discard()
  if (!after.open) foldFlap()
  else { deriveFlap(undefined, true); pushFlap() }
}
function deriveFlap(bounds?: Rect, animate = false): Rect | null {
  if (bounds) flapAnchor = bounds // Linux may still report the previous native position after a nudge.
  if (groupMinimized || !flap.state().open || !live(album.win) || !live(jflap.win)) return null
  if (!album.win.isVisible() || album.shaded) { foldFlap(); return null }
  const anchor = bounds ?? album.win.getBounds()
  const state = flapState()
  const next = flapBounds(anchor, screen.getDisplayMatching(anchor).workArea, flapVisiblePages(state.open, state.pages.length, state.reveal))
  if (!next) { foldFlap(true, 'There is no room for J-Flap on this display. Move the album and try again.'); return null }
  sizeFlap(next, animate)
  return next
}
// A bar window's size rule is w / (h - extraH) = aspect. macOS enforces it natively through setAspectRatio's extraSize.
// Windows and Linux ignore extraSize, so there the native lock gets the whole-window aspect at the window's current
// height. That ratio changes with height, so it is refreshed whenever the size changes (programmatic, resize end,
// limits, unshade); `keepProportion` corrects the small remaining error when a resize ends.
const lockAspect = (w: BrowserWindow, s: Satellite, height = w.getBounds().height): void => {
  if (s === jflap || s.free) w.setAspectRatio(0)
  else if (s.extraH === 0) w.setAspectRatio(s.aspect)
  else if (process.platform === 'darwin') w.setAspectRatio(s.aspect, { width: 0, height: s.extraH })
  else w.setAspectRatio(wholeAspect(height, s.aspect, s.extraH))
}
// A satellite's first-open size at a height (width from its aspect, never below `minWidth`).
const sizeAt = (s: Satellite, height: number, minWidth: number): { width: number; height: number } => ({ width: Math.max(minWidth, Math.round((height - s.extraH) * s.aspect)), height })
// Who is docked to whom (in memory; read back from the saved positions at startup). Any window can dock to any side
// of any other; docked windows follow their anchor, so everything docked to the player moves with it.
// DEFAULT_DOCKS (dock.ts): power | player | playlist, album above power, rack right of album.
let docks: Docks = { ...DEFAULT_DOCKS }
const live = (w: BrowserWindow | null): w is BrowserWindow => w !== null && !w.isDestroyed()
// Universal window lock: all open windows act as one group (a drag of any window moves the group, a resize of any window
// scales it, no tear-off or snapping). Saved as `windowsLocked`; every window is told over IPC.windowLocked.
let locked = false
let groupMinimized = false
// Dock ids of the open (visible) windows: the player and every shown side window.
const openIds = (): string[] => ['player', ...ordinarySatellites.filter((s) => live(s.win) && s.win.isVisible()).map((s) => s.hash)]
const allWindows = (): BrowserWindow[] => [win, ...satellites.map((s) => s.win)].filter(live)
function setLocked(v: boolean): void {
  if (v === locked || (v && !canLock(openIds(), docks))) return // idempotent; on only when all windows are one group
  locked = v
  saveSettings({ windowsLocked: v })
  // A resize still pending (resizeFrom, settle timer) is kept: settle() finishes it in the new mode (group scale or proportion fix).
  grab = null
  clearTimeout(jumpTimer)
  for (const w of allWindows()) w.webContents.send(IPC.windowLocked, locked)
}
// One lock-drag in progress: where every window sat, relative to the dragged one, when it began.
let grab: { id: string; at: number; last: Rect; pending?: Rect; offsets: Record<string, { dx: number; dy: number }> } | null = null
let jumpTimer: NodeJS.Timeout | undefined
// One code path for a locked drag of any window (player or side window): every visible window keeps its offset from the
// dragged one, so the 2 px gaps stay exact and docks are unchanged. A report far from the last accepted position is
// unconfirmed (openbox briefly reports (0,0) while it reparents a window): it is applied only if the window is still
// there 50 ms later, like the tear-off confirm. Normal drag steps are applied at once.
function lockedDrag(id: string, prev: Rect): void {
  const w = windowOf(id)
  if (!live(w)) return
  const now = Date.now()
  if (!grab || grab.id !== id || now - grab.at > 400) grab = { id, at: now, last: prev, offsets: grabOffsets(rectsNow(), id, prev) }
  grab.at = now
  const cur = w.getBounds()
  const apply = (at: Rect): void => {
    if (!grab || grab.id !== id) return
    grab.last = at
    grab.pending = undefined
    const rects = rectsNow()
    for (const [k, r] of Object.entries(placeGroup(rects, grab.offsets, id, at))) {
      const ww = windowOf(k)
      if (k !== id && live(ww) && !sameRect(r, ww.getBounds())) programmatic(ww, r)
    }
    deriveFlap(placeGroup(rects, grab.offsets, id, at).album)
  }
  clearTimeout(jumpTimer)
  // A jump is real if the report before it was a jump too and near it (a fast drag), not a lone bogus one.
  if (!isJump(grab.last, cur) || (grab.pending && jumpConfirmed(grab.pending, cur))) return apply(cur)
  grab.pending = cur
  jumpTimer = setTimeout(() => {
    const again = w.getBounds()
    if (locked && live(w) && Math.abs(again.x - cur.x) <= 1 && Math.abs(again.y - cur.y) <= 1) apply(again)
  }, 50)
}
// Last session (track, album, position): kept from engine events, saved on every state change, every few seconds
// while playing and on quit, and restored at startup stopped at the saved position (Play resumes there).
const SESSION_SAVE_MS = 5000
let session: Session | undefined // read at whenReady: userData is set further down
let sessionAlbum: Album | null = null
let albumEndPending: string | null = null
let loopSong = false
let sessionSavedAt = 0
let restoreLeft = 0 // restore states still to come (restoreStep)
let clearedAlbum: string | null = null // album still loaded when the rack was cleared: its progress stays unsaved (shouldSaveSession)
let resetSince: number | null = null
let clearing = false // the confirm dialog is open
// Reset player: the engine drops the track; the saved session goes too, or a relaunch would bring the album back.
function resetPlayerAction(): void {
  resetPlayer((c) => sidecar.send(c), () => {
    session = undefined
    resetSince = Date.now() // in-flight states of the old track must not rebuild the session (resetStep)
    restoreLeft = 0; albumEndPending = null; pendingMixtape = null; clearedAlbum = null
    saveSettings({ session }) // JSON drops the undefined key
  })
}
function saveSession(): void {
  if (!session || !shouldSaveSession(nowPlaying, clearedAlbum)) return
  saveSettings({ session })
  sessionSavedAt = Date.now()
}
// Cassette rack: every album loaded or scanned gets a spine (rack.json, read at whenReady: userData is set further down).
let rackFile: RackFile = { sort: 'recent', entries: [] }
let mixtapeStore: MixtapeStore
let pendingMixtape: string | null = null // consumed by the next loadPaths playlist reply
function rackNotice(message: string): void {
  if (live(rack.win)) rack.win.webContents.send(IPC.rackNotice, message)
}
function setRack(f: RackFile, durable = false): void {
  const sweep = (): void => sweepImages(f, coversDir(), flapImageDir())
  if (durable) { writeRack(join(app.getPath('userData'), 'rack.json'), f); sweep() }
  else saveRack(f, sweep)
  rackFile = f
  targetFlap()
  pushRack()
}
let rackSavedAt = 0
let nowPlaying: string | null = null // dir of the album in the deck (null: a single file or nothing)
let playingTrackPath: string | null = null
let editPlayback: EditPlayback = { path: null, status: 'empty', positionMs: 0 }
function publishMixtapeRows(id: string): void {
  const mixtape = mixtapeStore.list().find(m => m.id === id)
  if (!mixtape || nowPlaying !== id || !sessionAlbum) return
  sessionAlbum = playingMixtapeAlbum(sessionAlbum, mixtape, customCover(id))
  for (const w of allWindows()) w.webContents.send(IPC.event, { v: 1, type: 'playlist', album: sessionAlbum })
}
// Main's metadata overlay is replayed after the sidecar cache, including after a rename during playback.
function replayPlayingAlbum(w: BrowserWindow): void {
  if (sessionAlbum?.dir.startsWith('mixtape:')) w.webContents.send(IPC.event, { v: 1, type: 'playlist', album: sessionAlbum })
}
function pushRack(): void {
  const v = view(rackFile, nowPlaying)
  for (const w of [rack.win, win]) if (live(w)) w.webContents.send(IPC.rackChanged, v) // the player draws the album's cassette design
}
// An album's custom cover (Album Edit) as a data URL, or null. The name was validated by parseAlbumCustom (parseRack or
// planSave), so it is a bare file name and joining it under covers/ cannot leave that folder.
const coversDir = (): string => join(app.getPath('userData'), 'covers')
const customCover = (dir: string | null): string | null => readCover(dir?.startsWith('mixtape:')
  ? mixtapeStore?.list().find(m => m.id === dir)?.cover
  : rackFile.entries.find((e) => e.dir === dir)?.custom?.cover)
function readCover(name: string | undefined): string | null {
  return imageData(coversDir(), name)
}
// The spine of an album as loaded, with its saved customisation (record keeps custom, but the image is rebuilt here).
const spineOf = (a: Album): ReturnType<typeof makeSpine> => makeSpine(a, rackFile.entries.find((e) => e.dir === a.dir)?.custom, customCover(a.dir) ?? undefined)
// Main also publishes covers when the engine deduplicates its artwork (including absent art on restore).
// Replay this cache after Sidecar's, which may still contain an older engine artwork event.
const albumArtwork = new AlbumArtwork(customCover)
function pushArtwork(evt: NonNullable<AlbumArtwork['event']>): void {
  accentCover = evt.cover
  pushFlap()
  for (const w of allWindows()) w.webContents.send(IPC.event, evt)
}
// Options-save gate (see optionsStep): waits for a fresh engine's defaults, then skips the half-applied echoes.
let optionsSkip = AWAITING
const sidecar = new Sidecar(
  () => [win, ...satellites.map((s) => s.win)].filter(live),
  (evt) => {
    if (evt.type === 'options') loopSong = evt.loop
    const o = optionsStep(optionsSkip, evt, loadSettings().options)
    optionsSkip = o.skip
    if (o.save) saveSettings({ options: o.save })
    if (o.sync) for (const c of optionsCommands(loadSettings().options)) sidecar.send(c)
    if (evt.type === 'playlist') {
      const mixtape = evt.album?.dir === '' ? mixtapeStore.list().find(m => m.id === pendingMixtape) : undefined
      if (mixtape && evt.album) evt.album = playingMixtapeAlbum(evt.album, mixtape, customCover(mixtape.id))
      pendingMixtape = pendingAfterPlaylist(pendingMixtape, evt.album?.dir)
      const notice = skippedNotice(evt.skipped)
      if (notice) rackNotice(notice)
      sessionAlbum = evt.album
      nowPlaying = evt.album?.dir || null
      playingTrackPath = playlistTrackPath(evt.album, sidecar.currentTrackPath())
      accentCover = evt.album?.cover ?? null
      targetFlap()
      pushFlap()
      if (!evt.album?.dir) pushRack() // path lists without a known Mixtape never become rack albums
    }
    if (evt.type === 'state') {
      editPlayback = { path: evt.trackInfo?.path ?? null, status: evt.status, positionMs: evt.positionMs }
      playingTrackPath = evt.trackInfo?.path ?? null
      targetFlap()
      pushFlap()
    }
    if (evt.type === 'position') editPlayback.positionMs = evt.positionMs
    if (evt.type === 'error' && pendingMixtape) {
      pendingMixtape = null
      sidecar.send({ v: 1, type: 'stop' }) // a failed list load must not keep the previous track playing
    }
    if (evt.type === 'error' && evt.code === 'engine_crashed') {
      previewScans.reset()
      mixtapeScans.reset()
      importScans.reset()
      nowPlaying = null // the restored session's playlist event sets it again
      pushArtwork(albumArtwork.reset())
      targetFlap()
      pushRack()
    }
    // A rack preview's answer must not bump the album in Recent.
    if (evt.type === 'pathsInfo') mixtapeScans.answer(evt.paths, evt.tracks)
    const preview = evt.type === 'albumInfo' && previewScans.answer(evt.path, evt.album)
    if (evt.type === 'albumInfo' && !preview && importScans.answer(evt.path, evt.album)) importAnswers++ // frees the next import scan; still recorded below
    if (preview && !evt.album) setRack(remove(rackFile, evt.path)) // unreadable folder (a timeout keeps the spine)
    if ((evt.type === 'playlist' || evt.type === 'albumInfo') && evt.album?.dir && !preview) {
      clearedAlbum = null // re-added: starts fresh
      setRack(record(rackFile, spineOf(evt.album), Date.now()))
    }
    // Playlist changes must select the override even without a following artwork event: the engine only emits
    // changed images. Keep the original engine image separately so overrides never become the fallback.
    if (evt.type === 'playlist') {
      if (evt.album) evt.album.cover = customCover(evt.album.dir) ?? evt.album.cover
      pushArtwork(albumArtwork.playlist(nowPlaying))
    }
    if (evt.type === 'artwork') {
      evt.cover = albumArtwork.artwork(evt.cover).cover
      accentCover = evt.cover
      pushFlap()
    }
    if (resetSince !== null) {
      resetSince = resetStep(resetSince, evt, Date.now())
      if (resetSince !== null) return o.forward
    }
    restoreLeft = restoreStep(restoreLeft, evt)
    if (restoreLeft > 0) return o.forward
    // (restoreLeft above also covers a rack:play's load+seek, whose 0:00 state must not overwrite the resume point.)
    // Resume point of the loaded album: no rack:changed (renderers never see it), saved like the session.
    const progress = foldAlbumProgress(albumEndPending, session, sessionAlbum, rackFile, evt, loopSong)
    albumEndPending = progress.pending
    const folded = progress.rack
    if (folded !== rackFile) {
      rackFile = folded
      if (evt.type === 'state' || evt.type === 'ended' || Date.now() - rackSavedAt >= SESSION_SAVE_MS) {
        saveRack(rackFile)
        rackSavedAt = Date.now()
      }
    }
    const next = progress.session
    if (next === session || !shouldSaveSession(nowPlaying, clearedAlbum)) return o.forward
    session = next
    if (evt.type === 'state' || evt.type === 'ended' || Date.now() - sessionSavedAt >= SESSION_SAVE_MS) saveSession()
    return o.forward
  }
)
const previewScans = scanWaiter((path) => sidecar.send({ v: 1, type: 'scanAlbum', path }), 5000)
const mixtapeScans = scanWaiter<Album['tracks'], string[]>((paths) => sidecar.send({ v: 1, type: 'scanPaths', paths }), 5000, JSON.stringify)
const previewMixtape = mixtapePreview((paths) => mixtapeScans.request(paths))
// Import scans go one at a time; the timeout only keeps a lost reply from stalling the import (a late reply still records).
const importScans = scanWaiter((path) => sidecar.send({ v: 1, type: 'scanAlbum', path }), 10000)
let importAnswers = 0 // import scan replies seen: a request that adds none timed out (any reply shows the engine is alive)
const devUrl = process.env.ELECTRON_RENDERER_URL

const isFrom = (w: BrowserWindow | null, e: IpcMainEvent | IpcMainInvokeEvent): boolean => live(w) && e.sender === w.webContents && e.senderFrame === w.webContents.mainFrame
const fromInfoWindow = (e: IpcMainEvent | IpcMainInvokeEvent): boolean => infoWindows().some((w) => isFrom(w, e))
function fromAppWindow(e: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return [win, ...satellites.map((s) => s.win)].some((w) => isFrom(w, e))
}

// Album Edit dialog (#edit): one frameless window over the player. It is not a satellite, so it never docks, joins the
// lock, counts in openIds/hiddenWindows or saves bounds, and it gets no engine events (Sidecar's window list). It may
// call only the edit IPC (fromEditWindow), and fromAppWindow does not accept it.
let editWin: BrowserWindow | null = null
let editDir: string | null = null // the album being edited
let editSection: EditSection | undefined
let pendingCover: PendingCover | null = null // picked, not saved yet; dropped on close or retarget
const fromEditWindow = (e: IpcMainEvent | IpcMainInvokeEvent): boolean => isFrom(editWin, e)
async function editStateFor(dir: string): Promise<AlbumEditState | null> {
  const entry = rackFile.entries.find((e) => e.dir === dir)
  if (!entry) return null
  const mixtape = mixtapeStore.list().find(m => m.id === dir)
  const album = mixtape ? mixtapeAlbum(mixtape) : existsSync(dir) ? await previewScans.request(dir).catch(() => null) : null
  const now = rackFile.entries.find((e) => e.dir === dir) // re-read: the rack may have changed during the scan
  return now ? editState(now, album, customCover(dir), spineText, editSection) : null
}
/** Editable targets get native clipboard roles; other targets keep their window menu. */
function installEditMenu(w: BrowserWindow, fallback?: () => void): void {
  w.webContents.on('context-menu', (_e, params) => {
    const edit = editMenu(params, w.webContents)
    if (edit?.length) Menu.buildFromTemplate(edit).popup({ window: w })
    else fallback?.()
  })
}

function openAlbumEdit(dir: string, section?: EditSection): void {
  if (!live(win) || !rackFile.entries.some((e) => e.dir === dir)) return
  editDir = dir
  editSection = section
  pendingCover = null
  if (live(editWin)) {
    editWin.focus()
    const w = editWin
    void editStateFor(dir).then((st) => st && editDir === dir && live(w) && w.webContents.send(IPC.albumEditChanged, st))
    return
  }
  const pb = win.getBounds()
  const w = new BrowserWindow({
    ...editBounds(pb, screen.getDisplayMatching(pb).workArea),
    useContentSize: true,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    parent: win, // stays above the player and closes with it
    title: 'Cassette Player: Edit Album',
    transparent: true,
    backgroundColor: '#00000000',
    show: false,
    webPreferences: { preload: join(__dirname, '../preload/index.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  editWin = w
  installEditMenu(w)
  w.once('ready-to-show', () => w.show())
  w.on('system-context-menu', (e) => e.preventDefault())
  w.on('maximize', () => w.unmaximize()) // Linux ignores maximizable:false; nothing may maximize
  w.on('system-context-menu', (e) => e.preventDefault()) // no OS window menu on its drag strip
  w.on('closed', () => {
    if (editWin === w) {
      editWin = null
      editDir = null
      editSection = undefined
      pendingCover = null
    }
  })
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e, url) => {
    if (!devUrl || !url.startsWith(devUrl)) e.preventDefault()
  })
  if (devUrl) void w.loadURL(`${devUrl}#edit`)
  else void w.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'edit' })
}
const MAX_COVER_BYTES = MAX_IMAGE_BYTES
// The native image dialog; the picked file is decoded and scaled to at most 1000 px on its longest side, as JPEG
// bytes (null when cancelled). Only main ever sees the path. Throws a readable message on an unusable file.
async function pickCoverImage(parent: BrowserWindow, albumDir: string | null): Promise<Buffer | null> {
  const r = await dialog.showOpenDialog(parent, imagePickOptions({ albumDir, lastOpenDir: lastOpenDir(), exists: existsSync }))
  const file = r.canceled ? null : (r.filePaths[0] ?? null)
  if (!file) return null
  const st = statSync(file, { throwIfNoEntry: false })
  if (!st?.isFile() || st.size > MAX_COVER_BYTES) throw new Error('That file is not a usable image (over 10 MB or not a file).')
  let img = nativeImage.createFromPath(file)
  if (img.isEmpty()) throw new Error('That image could not be read. Use a JPEG or PNG file.')
  const { width, height } = img.getSize()
  if (coverTooLarge({ width, height })) throw new Error('That image is too large.')
  if (Math.max(width, height) > 1000) img = img.resize(width >= height ? { width: 1000, quality: 'best' } : { height: 1000, quality: 'best' })
  return img.toJPEG(90)
}
// The edit dialog's pick: kept in memory under a random token until a save names it.
async function pickAlbumCover(parent: BrowserWindow): Promise<{ token: string; dataUrl: string } | null> {
  const dir = editDir
  const jpeg = await pickCoverImage(parent, dir)
  // Retargeted or closed while the dialog was open: this pick belongs to no edit.
  if (!jpeg || editWin !== parent || editDir !== dir) return null
  pendingCover = { token: randomBytes(16).toString('hex'), jpeg }
  return { token: pendingCover.token, dataUrl: 'data:image/jpeg;base64,' + jpeg.toString('base64') }
}
async function saveAlbumEdit(arg: unknown): Promise<void> {
  const plan = planSave(arg, rackFile.entries, pendingCover, parseAlbumCustom, editDir) // throws on anything invalid
  await applyAlbumEdit(plan, () => planSave(arg, rackFile.entries, pendingCover, parseAlbumCustom, editDir))
  if (plan.write) pendingCover = null
}
// The Cover art window's edit button: a new cover for the playing album, saved at once. The target is main's
// nowPlaying, read when the button is pressed; the renderer sends nothing.
let settingCover = false // the dialog is open: further presses are ignored
async function setAlbumCover(parent: BrowserWindow, clear = false): Promise<{ ok: boolean }> {
  const dir = nowPlaying
  if (settingCover || !rackFile.entries.some((e) => e.dir === dir)) return { ok: false }
  settingCover = true
  try {
    const jpeg = clear ? null : await pickCoverImage(parent, dir)
    const plan = clear ? planClearCover(rackFile.entries, dir) : jpeg && planCoverOnly(rackFile.entries, dir, jpeg) // re-read after the picker
    if (!plan) return { ok: false }
    await applyAlbumEdit(plan)
    // The edit dialog open on this album shows the new saved cover; its unsaved form is left alone.
    if (live(editWin) && editDir === plan.dir) editWin.webContents.send(IPC.albumEditCover, { dir: plan.dir, cover: customCover(plan.dir) })
    return { ok: true }
  } catch (err) {
    console.warn('[main] cover not changed:', err)
    if (live(parent)) void dialog.showMessageBox(parent, { type: 'error', message: 'The cover was not changed.', detail: err instanceof Error ? err.message : String(err) })
    return { ok: false }
  } finally {
    settingCover = false
  }
}
// Stores a checked save (planSave or planCoverOnly) and updates the rack, spines and live artwork in every window.
async function applyAlbumEdit(plan: SavePlan, revalidate?: () => SavePlan): Promise<void> {
  const mixtape = mixtapeStore.list().find(m => m.id === plan.dir)
  const album = mixtape ? mixtapeAlbum(mixtape) : existsSync(plan.dir) ? await previewScans.request(plan.dir).catch(() => null) : null
  if (!album) throw new Error('The album folder could not be read.')
  // Scanning yields to other editors: validate the target again and use current cover/customization at commit time.
  if (revalidate) plan = revalidate()
  if (plan.write) {
    mkdirSync(coversDir(), { recursive: true })
    atomicFile(join(coversDir(), plan.write.name), plan.write.jpeg)
  }
  const entry = rackFile.entries.find((e) => e.dir === plan.dir)
  if (!entry) throw new Error('The album was removed from the rack.')
  // A cover-only save merges into the entry as it is now (no await from here to setRack), so an Edit save made
  // during the scan above keeps its design, text and colours.
  const { design, custom } = plan.coverOnly ? mergeCover(entry, plan.write?.name) : plan
  const cover = readCover(custom.cover)
  if (mixtape) {
    mixtapeStore.editMetadata(plan.dir, { ...(plan.name ? { name: plan.name } : {}), cover: custom.cover ?? null })
    album.title = mixtapeStore.list().find(m => m.id === plan.dir)!.name
  }
  setRack(editAlbum(rackFile, plan.dir, makeSpine(album, custom, cover ?? undefined), design, custom), true)
  if (mixtape && sessionAlbum?.dir === plan.dir) {
    sessionAlbum = playingMixtapeAlbum(sessionAlbum, { ...mixtape, name: album.title! }, cover)
    for (const w of allWindows()) replayPlayingAlbum(w)
  }
  // Update live and cached artwork, including a return to the folder cover after Reset.
  const art = albumArtwork.edited(plan.dir, album.cover)
  if (art) {
    if (sessionAlbum?.dir === plan.dir) sessionAlbum.cover = art.cover
    pushArtwork(art)
  }
}

const ASPECT = WINDOW.width / WINDOW.height
const PLAYER: Limits = { ...UNSET } // the player's limits, from its display (applyLimits)
// The work area of the display under `b`; the primary display for a window with no position yet (centered).
const areaOf = (b?: { x?: number; y?: number; width: number; height: number }): Rect =>
  (b?.x === undefined || b.y === undefined ? screen.getPrimaryDisplay() : screen.getDisplayMatching(b as Rect)).workArea

// Sizes below are content sizes (the window is frameless, so content == window).
// Returns the saved bounds fitted to a visible display, or null if there are none or they are off-screen.
function fitSaved(saved: WindowState | undefined, aspect: number, designH: number, free: boolean, extraH = 0, freeMin?: { width: number; height: number }): { x: number; y: number; width: number; height: number } | null {
  if (!saved) return null
  const visible = screen.getAllDisplays().some((d) => {
    const a = d.workArea
    const ow = Math.min(saved.x + saved.width, a.x + a.width) - Math.max(saved.x, a.x)
    const oh = Math.min(saved.y + saved.height, a.y + a.height) - Math.max(saved.y, a.y)
    return ow >= 100 && oh >= 50
  })
  if (!visible) return null
  // Fitted to the work area of the display the window lands on (null aspect: a free window).
  const a = screen.getDisplayMatching({ x: saved.x, y: saved.y, width: saved.width, height: saved.height }).workArea
  if (!fitsWorkArea(saved, a)) return null
  return { x: Math.round(saved.x), y: Math.round(saved.y), ...fitSize(saved, free ? null : aspect, displayLimits(aspect, a, designH, free, extraH, freeMin), a, extraH) }
}

function initialBounds(): { x?: number; y?: number; width: number; height: number } {
  const fitted = fitSaved(loadSettings().window, ASPECT, WINDOW.height, false)
  if (fitted) return fitted
  // The default group (power deck, player, playlist in a row, album and rack above) fits the primary display.
  const height = Math.min(defaultPlayerHeight(areaOf(), ASPECT + PL_ASPECT + PD_ASPECT, 2), initialHeight(WINDOW.height, areaOf().height), Math.floor(0.97 * limitsFor(rack, areaOf()).maxHeight))
  return { width: Math.round(height * ASPECT), height }
}

// A side window reopens at its saved bounds (if still on screen); the first time it takes the player's height.
// A docked window is placed by its dock when it is shown, so its start position does not matter much.
function satelliteBounds(s: Satellite): { x?: number; y?: number; width: number; height: number } {
  if (s === jflap && live(album.win)) return flapBounds(flapAnchor ?? album.win.getBounds(), screen.getDisplayMatching(flapAnchor ?? album.win.getBounds()).workArea) ?? { width: 100, height: 134 }
  const fitted = fitSaved(s.key ? loadSettings()[s.key] : undefined, s.aspect, s.designH, s.free, s.extraH, s.freeMin)
  if (fitted) return fitted
  const p = live(win) ? win.getBounds() : undefined
  const l = limitsFor(s, areaOf(p))
  const size = sizeAt(s, Math.min(l.maxHeight, Math.max(l.minHeight, p?.height ?? 0)), l.minWidth)
  // The rack spans album to playlist edge in the designed layout: its first-open width is what fills the top row.
  if (s === rack && p) {
    const at = (o: Satellite): { width: number; height: number } => sizeAt(o, p.height, limitsFor(o, areaOf(p)).minWidth)
    size.width = resetRects({ player: p, playlist: at(playlist), album: at(album), rack: size, power: at(power) }, p, l.maxWidth).rack.width
  }
  return p ? { ...size, x: p.x + p.width, y: p.y } : size
}

// Read the docks back from the saved positions (a window saved flush against the group is docked again).
function restoreDocks(): void {
  const st = loadSettings()
  if (!st.window) return
  const saved: Record<string, Rect> = { player: st.window }
  for (const s of ordinarySatellites) if (s.key && st[s.key]) saved[s.hash] = st[s.key]!
  const found = inferDocks(saved, ['player', ...satellites.map((s) => s.hash)])
  for (const s of ordinarySatellites) if (saved[s.hash]) docks[s.hash] = found[s.hash]
}

// Shared by the debounced save and the immediate save before the player destroys the window.
function persistSatellite(s: Satellite): void {
  if (!s.key) return
  const w = s.win
  if (!live(w) || w.isMinimized()) return
  const nb = w.getNormalBounds()
  // While shaded, save the full size so a restart does not open a stub.
  const { x, y, width, height } = s.shaded && s.expanded ? expandedAt(nb, s.expanded) : nb
  saveSettings({ [s.key]: { x, y, width, height } })
}

// Bounds changes we make ourselves: their move/resize events must not be read as user drags (feedback loop).
// Linux delivers move/resize asynchronously (a slow X server can take several hundred ms), some X11 window managers apply a new size before the new
// position, and several changes can be in flight at once (a resize syncs on every step). So an event is ours while
// the window sits at a position we asked for or left in the last second; any other position is a user drag, even
// right after our own change (a drag can go on after a mid-drag snap).
const expected = new Map<BrowserWindow, Array<Rect & { until: number }>>()
function programmatic(w: BrowserWindow, r: Rect): void {
  const b = w.getBounds()
  const until = Date.now() + 1000
  const keep = (expected.get(w) ?? []).filter((p) => p.until >= until - 1000)
  // Old and new rects, and the mixes a two-step X11 configure passes through.
  const mix = [b, r, { ...b, width: r.width, height: r.height }, { ...r, width: b.width, height: b.height }]
  expected.set(w, [...keep, ...mix.map((m) => ({ ...m, until }))])
  // A pure move uses setPosition: on Windows at fractional display scaling, setBounds can drift the size by a pixel.
  if (b.width === r.width && b.height === r.height) w.setPosition(r.x, r.y)
  else w.setBounds(r)
  const sat = satellites.find((x) => x.win === w)
  if (sat && sat.extraH > 0 && !sat.shaded) lockAspect(w, sat, r.height) // the lock's ratio depends on height
}
// `sized`: a resize is ours only if the size matches too (a user resize from the far corner keeps the position).
function isOwn(w: BrowserWindow, sized = false): boolean {
  const now = Date.now()
  const b = w.getBounds()
  const near = (p: number, q: number): boolean => Math.abs(p - q) <= 1
  return (expected.get(w) ?? []).some(
    (p) => p.until >= now && near(b.x, p.x) && near(b.y, p.y) && (!sized || (near(b.width, p.width) && near(b.height, p.height)))
  )
}
// The last user move or resize: another window's event right after it is a consequence (a window manager keeping a
// side window on screen moves it elsewhere than we asked), never a drag of that window.
let userChange = { id: '', at: 0 }
const userChanged = (id: string): void => void (userChange = { id, at: Date.now() })
const busyElsewhere = (id: string): boolean => userChange.id !== id && Date.now() - userChange.at < 300
const sameRect = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

// GTK ignores size changes on a non-resizable window (a shaded one): lift the lock around the change, then leave the
// window `resizable`. X11 pins a fixed window's minimum size to its size, so a new minimum (`min`) is set inside the lift too.
function resizeFixed(w: BrowserWindow, r: Rect, min?: [number, number], resizable = w.isResizable()): void {
  w.setResizable(true)
  if (min) w.setMinimumSize(...min)
  programmatic(w, r)
  w.setResizable(resizable)
}
function setRect(w: BrowserWindow, r: Rect): void {
  const b = w.getBounds()
  if (sameRect(r, b)) return
  if (r.width === b.width && r.height === b.height) programmatic(w, r)
  else resizeFixed(w, r)
}

// Bounds of the player and the visible side windows (plus `extra`, about to be shown), by dock id. `over` replaces
// bounds we just set: Linux applies them asynchronously, so getBounds() can still report the old ones.
function rectsNow(over: Record<string, Rect> = {}, extra?: Satellite): Record<string, Rect> {
  const out: Record<string, Rect> = {}
  if (live(win)) out.player = win.getBounds()
  for (const s of ordinarySatellites) if (live(s.win) && (s.win.isVisible() || s === extra)) out[s.hash] = s.win.getBounds()
  for (const [id, r] of Object.entries(over)) if (out[id]) out[id] = r
  return out
}

// Bring every window to where it belongs: docked windows are placed against their anchor, each keeping its own size.
// Returns the bounds it laid out (empty while the player is minimized).
function sync(over: Record<string, Rect> = {}, extra?: Satellite): Record<string, Rect> {
  if (!live(win) || win.isMinimized()) return {} // a minimized player's bounds can be bogus
  const out = layout(rectsNow(over, extra), docks)
  for (const s of satellites) if (live(s.win) && out[s.hash]) setRect(s.win, out[s.hash])
  deriveFlap(out.album)
  parentDocked()
  return out
}

// macOS moves a window only when the drag ends (no move events during it), so the player's docked windows are made
// its child windows there: the window server then carries them along live. Other platforms follow via sync().
function parentDocked(): void {
  if (process.platform !== 'darwin' || !live(win)) return
  const group = subtree(docks, 'player')
  for (const s of satellites) {
    if (!live(s.win)) continue
    const want = s === jflap ? (s.win.isVisible() ? album.win : null) : group.has(s.hash) ? win : null
    if (s.win.getParentWindow() !== want) s.win.setParentWindow(want)
  }
}

// A window was dropped after a user drag: snap it to the nearest edge of a window outside its own group (the group
// comes along), then read the docks from the new geometry. Hidden windows keep their docks.
function settle(id: string): void {
  if (!live(win) || win.isMinimized() || gated()) return
  if (locked) return settleLocked(id)
  const rects = rectsNow(keepProportion(id))
  const me = rects[id]
  if (!me) return
  const group = subtree(docks, id)
  const to = snap(me, Object.fromEntries(Object.entries(rects).filter(([k]) => !group.has(k))))
  const w = id === 'player' ? win : (satellites.find((s) => s.hash === id)?.win ?? null)
  if (!sameRect(to, me) && live(w)) programmatic(w, to)
  // The dropped group's own docks are kept until the new ones are read, so it moves as one.
  const placed = sync({ [id]: to })
  const next = inferDocks(placed, ['player', id, ...satellites.map((s) => s.hash)])
  for (const s of satellites) if (!placed[s.hash]) next[s.hash] = docks[s.hash]
  docks = next
  parentDocked()
  // A resize at the screen edge must not leave docked windows off screen (or clamped over the player). A drop is left
  // where the user put it: off screen is allowed where the OS allows it.
  if ((resizedSinceSettle && fitPlayerGroup(placed)) || resizeTarget.size) fitSoon()
  resizedSinceSettle = false
  if (placed[id] && lastDisplay.get(id) !== screen.getDisplayMatching(placed[id]).id) applyLimits(placed)
}
let resizedSinceSettle = false

// Locked: a drop changes nothing (no snap, docks kept). A resize that ended scales the whole group by one factor. It is
// applied at the end, not live: the group's top-left stays pinned, which would fight the user while they drag the resized
// window's left or top edge. During the resize the other windows simply stay put (sync is skipped while locked).
function sizeRules(): Record<string, SizeRule> {
  const rules: Record<string, SizeRule> = { player: { aspect: ASPECT, extraH: 0, limits: PLAYER } }
  for (const s of ordinarySatellites) rules[s.hash] = { aspect: s.free ? null : s.aspect, extraH: s.extraH, limits: s }
  return rules
}
function settleLocked(id: string): void {
  const from = resizeFrom.get(id)
  resizeFrom.delete(id)
  resizedSinceSettle = false
  const w = windowOf(id)
  if (!from || !live(w)) return
  const rects = rectsNow()
  const next = w.getBounds()
  rects[id] = from
  const laid = lockedResize({ groupResize, layout }, rects, docks, sizeRules(), satellites.filter((s) => s.shaded).map((s) => s.hash), id, next)
  for (const [k, r] of Object.entries(laid)) {
    const ww = windowOf(k)
    if (!live(ww)) continue
    resizeFixed(ww, r) // always set: Linux can report stale bounds
    const s = satellites.find((x) => x.hash === k)
    if (s && !s.shaded) lockAspect(ww, s, r.height) // the native aspect lock follows the new height
  }
  deriveFlap(laid.album)
  parentDocked()
  saveRects(laid)
  fitPlayerGroup(laid) // the group may now reach past the screen edge: move it, never pull windows apart
}

// A user resize keeps the window's aspect and size limits. Windows and macOS enforce the aspect during the resize; an
// X11 window manager (KWin) may not, so the size is fixed when the resize ends. `resizeFrom` holds each window's bounds
// from before its current resize, which tells which edge the user moved.
const resizeFrom = new Map<string, Rect>()
const resizeTarget = new Map<string, Rect>() // fixes a window manager has not applied yet (the user still holds the window)
const windowOf = (id: string): BrowserWindow | null => (id === 'player' ? win : (satellites.find((s) => s.hash === id)?.win ?? null))
function keepProportion(id: string): Record<string, Rect> {
  const from = resizeFrom.get(id)
  resizeFrom.delete(id)
  const s = satellites.find((x) => x.hash === id)
  const w = windowOf(id)
  if (!from || !live(w) || s?.shaded) return {}
  const cur = w.getBounds()
  if (s && s.extraH > 0) lockAspect(w, s, cur.height) // resize ended: relock at the new height
  const lim = s ?? PLAYER
  // Moved edges snap to nearby edges of the other windows (so windows tile); that also keeps an aspect window's aspect.
  const others = Object.entries(rectsNow()).filter(([k]) => k !== id).map(([, r]) => r)
  const snapped = snapResize(cur, from, others, s?.free ? null : s ? (s.aspect * (cur.height - s.extraH)) / cur.height : ASPECT, lim, s?.extraH ?? 0)
  if (!sameRect(snapped, cur)) {
    // snapResize assumes the whole window keeps one aspect; for a bar window re-impose the body aspect on its result.
    const fixed = s && s.extraH > 0 ? proportional(snapped, cur, s.aspect, lim, s.extraH) : snapped
    programmatic(w, fixed)
    if (s) lockAspect(w, s, lockHeightAfterResize(s.extraH, cur, fixed) ?? fixed.height) // keep the native lock in step
    resizeTarget.set(id, fixed)
    return { [id]: fixed }
  }
  if (s?.free) return {} // a free window keeps the size the user gave it
  const want = proportional(cur, from, s ? s.aspect : ASPECT, lim, s?.extraH)
  if (Math.abs(want.width - cur.width) <= 1 && Math.abs(want.height - cur.height) <= 1) return {}
  programmatic(w, want)
  if (s) lockAspect(w, s, lockHeightAfterResize(s.extraH, cur, want) ?? want.height) // else the WM's stale lock undoes the fix
  resizeTarget.set(id, want)
  return { [id]: want }
}
// A window manager ignores our move while the user still holds the window (a resize paused mid-way): try again
// until the group fits, or the user changes something.
let fitTimer: NodeJS.Timeout | undefined
function fitSoon(tries = 0): void {
  fitTimer = setTimeout(() => {
    for (const [id, want] of resizeTarget) {
      const w = windowOf(id)
      const b = live(w) ? w.getBounds() : want
      if (Math.abs(b.width - want.width) <= 1 && Math.abs(b.height - want.height) <= 1) resizeTarget.delete(id)
      else if (live(w)) programmatic(w, { ...b, width: want.width, height: want.height })
    }
    if ((fitPlayerGroup(sync()) || resizeTarget.size) && tries < 40) fitSoon(tries + 1)
    else resizeTarget.clear()
  }, 250)
}
const settleTimers = new Map<string, NodeJS.Timeout>()
function settleSoon(id: string): void {
  clearTimeout(fitTimer)
  resizeTarget.clear()
  clearTimeout(settleTimers.get(id))
  settleTimers.set(id, setTimeout(() => settle(id), 120))
}

// Show a wanted satellite on a real hidden -> shown transition only.
// Hide a side window. macOS drops a hidden child window from its parent while Electron still reports the parent, so
// parentDocked would never attach it again and activating the app would leave it behind: detach it first.
function hideSatellite(w: BrowserWindow): void {
  if (w === album.win && !groupMinimized) foldFlap()
  if (process.platform === 'darwin') w.setParentWindow(null)
  w.hide()
}

// While the side windows of a first launch or a reset are being shown, no dock is read back from their geometry (launchGate.ts).
let launching: ReturnType<typeof launchGate> | null = null
const gated = (): boolean => !!launching?.active()
function beginLaunch(): void {
  const pending = ordinarySatellites.filter((s) => s.wanted && !(live(s.win) && s.win.isVisible())).map((s) => s.hash)
  if (!pending.length) return
  const gate = launchGate(pending)
  launching = gate
  setTimeout(() => { if (launching === gate) endLaunch() }, 15500) // a window that never shows
}
// Every window is up (or the deadline passed): place the whole group from its docks once.
function endLaunch(): void {
  launching = null
  sync()
}

// Set by openSatellite for a user's open, consumed by the next showSatellite (also after ready-to-show).
const userOpen = oneShot() // a one-shot flag: take() reads and clears it
function showSatellite(s: Satellite): void {
  const restoring = !userOpen.take() // consume first: an early return must not leave it set for a later restore
  if (!live(s.win)) return
  if (s.win.isVisible()) { if (s === jflap) deriveFlap(undefined, true); return }
  if (s.win.isMinimized()) s.win.restore()
  const flapAt = s === jflap ? deriveFlap(flapAnchor) : null
  if (s === jflap && !flapAt) return
  if (s !== jflap) dockOnShow(s)
  if (flapAt) sizeFlap(flapAt) // full width before it shows: the hinges alone play the unfold
  const focus = showsWithFocus(s.hash, restoring)
  if (focus) { s.win.show(); s.win.moveTop(); s.win.focus() } else s.win.showInactive()
  parentDocked() // macOS attaches child windows only once they are visible
  if (launching?.shown(s.hash)) endLaunch()
}

// Place a satellite before it is shown: by its dock, or at its saved spot if detached (a detached one saved over the
// player is docked back to its default side). Then nudge the player's group onto the screen.
function dockOnShow(s: Satellite): void {
  if (!live(win) || !live(s.win)) return
  // While locked it always rejoins the group at its dock spot.
  if (!docks[s.hash] && (locked || overlaps(win.getBounds(), s.win.getBounds()))) docks[s.hash] = DEFAULT_DOCKS[s.hash]
  fitPlayerGroup(sync({}, s), s)
}

// Nudge the player's docked group onto the screen (laid out in `rects`), unless that would push the player onto a
// loose window. Returns whether it nudged.
function fitPlayerGroup(rects: Record<string, Rect>, extra?: Satellite): boolean {
  const p = rects.player
  if (!p || !live(win)) return false
  const group = subtree(docks, 'player')
  const members = [...group].filter((id) => rects[id]).map((id) => rects[id])
  const area = screen.getDisplayMatching(p).workArea
  const { dx, dy } = flap.state().open && rects.album && group.has('album')
    ? flapGroupNudge(members, rects.album, area)
    : fitGroup(members, area)
  if (!dx && !dy) return false
  const moved = { ...p, x: p.x + dx, y: p.y + dy }
  // Never nudge the player onto a detached window.
  if (Object.entries(rects).some(([id, r]) => !group.has(id) && overlaps(moved, r))) return false
  programmatic(win, moved) // the nudge
  sync({ player: moved }, extra)
  return true
}

// Like sync(), but a window cannot go above the work area's top: a docked window that would (the player dragged a few
// px up, a rack above it) is clamped there and loses its GAP. Push the player down instead so the group keeps its gaps.
function syncKeepTop(): void {
  const rects = rectsNow()
  const laid = layout(rects, docks)
  const group = [...subtree(docks, 'player')].filter((id) => id !== 'player' && laid[id]).map((id) => laid[id])
  const { dy } = laid.player ? fitGroup([laid.player, ...group], screen.getDisplayMatching(laid.player).workArea) : { dy: 0 }
  if (dy <= 0 || !live(win)) {
    sync()
    return
  }
  const moved = { ...laid.player, y: laid.player.y + dy }
  programmatic(win, moved)
  sync({ player: moved })
}

function lastOpenDir(): string | undefined {
  const dir = loadSettings().lastOpenDir
  if (!dir) return undefined
  try {
    return existsSync(dir) && statSync(dir).isDirectory() ? dir : undefined
  } catch {
    return undefined
  }
}

// Each window's size limits come from the work area of the display it is on. Re-applied when displays change or a
// window lands on another display; a window now outside its limits is resized (docks kept). `over`: bounds just set
// (Linux applies them asynchronously). A shaded side window keeps its bar; its new limits apply on unshade.
const lastDisplay = new Map<string, number>()
function applyLimits(over: Record<string, Rect> = {}): boolean {
  const all = [{ id: 'player', w: win, aspect: ASPECT, designH: WINDOW.height, free: false, extraH: 0, freeMin: undefined, l: PLAYER, shaded: false }, ...ordinarySatellites.map((s) => ({ id: s.hash, w: s.win, aspect: s.aspect, designH: s.designH, free: s.free, extraH: s.extraH, freeMin: s.freeMin, l: s as Limits, shaded: s.shaded }))]
  const resized: Record<string, Rect> = {}
  const groupOut: string[] = [] // locked: windows now outside their limits, fixed together below instead of one by one
  for (const { id, w, aspect, designH, free, extraH, freeMin, l, shaded } of all) {
    if (!live(w)) continue
    const b = over[id] ?? w.getBounds()
    const d = screen.getDisplayMatching(b)
    lastDisplay.set(id, d.id)
    Object.assign(l, displayLimits(aspect, d.workArea, designH, free, extraH, freeMin))
    if (shaded) continue
    const out = b.width < l.minWidth || b.width > l.maxWidth || b.height < l.minHeight || b.height > l.maxHeight
    if (locked && out) {
      groupOut.push(id)
      continue
    }
    const r = clampToLimits(b, free ? null : aspect, l, extraH)
    // A lower max before the shrink would let the OS shrink it first, a move we could read as a user resize.
    const grow = r.width > b.width || r.height > b.height
    if (!out || grow) w.setMaximumSize(l.maxWidth, l.maxHeight)
    if (out) resizeFixed(w, r, [l.minWidth, l.minHeight])
    else w.setMinimumSize(l.minWidth, l.minHeight)
    if (out && !grow) w.setMaximumSize(l.maxWidth, l.maxHeight)
    if (out) resized[id] = r
  }
  if (groupOut.length) {
    // Locked: never shrink one window alone. Scale the whole group by one factor that respects every limit, then keep it on screen.
    const rects = rectsNow(over)
    const laid = lockedResize({ groupResize, layout }, rects, docks, sizeRules(), satellites.filter((s) => s.shaded).map((s) => s.hash), 'player', rects.player)
    for (const [k, r] of Object.entries(laid)) {
      const ww = windowOf(k)
      const l = k === 'player' ? PLAYER : (satellites.find((x) => x.hash === k) as Limits)
      if (!live(ww)) continue
      ww.setMaximumSize(Math.max(l.maxWidth, r.width), Math.max(l.maxHeight, r.height)) // room to grow first
      resizeFixed(ww, r, [l.minWidth, l.minHeight])
      ww.setMaximumSize(l.maxWidth, l.maxHeight)
      const s = satellites.find((x) => x.hash === k)
      if (s && !s.shaded) lockAspect(ww, s, r.height)
    }
    parentDocked()
    fitPlayerGroup(laid)
    return true
  }
  if (Object.keys(resized).length) sync({ ...over, ...resized })
  deriveFlap(over.album)
  return false
}

function createWindow(): void {
  const b = initialBounds()
  Object.assign(PLAYER, displayLimits(ASPECT, areaOf(b), WINDOW.height))
  const w = new BrowserWindow({
    ...(b.x !== undefined && b.y !== undefined ? { x: b.x, y: b.y } : { center: true }),
    width: b.width,
    height: b.height,
    ...PLAYER,
    useContentSize: true,
    frame: false,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    title: 'Cassette Player: Retro',
    icon,
    transparent: true, // rounded corners
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      // electron-vite emits the preload as CommonJS (.cjs): sandboxed renderers cannot load ESM preloads.
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win = w
  w.setAspectRatio(ASPECT)
  w.once('ready-to-show', () => {
    w.show()
    restoreDocks()
    // A saved lock stays only if the restored arrangement is still one group (a changed display can break it).
    const hiddenAtStart = loadSettings().hiddenWindows ?? []
    const openAtStart = ['player', ...ordinarySatellites.filter((s) => !hiddenAtStart.includes(s.hash)).map((s) => s.hash)]
    locked = restoreLocked(loadSettings().windowsLocked, openAtStart, docks)
    if (!locked && loadSettings().windowsLocked) saveSettings({ windowsLocked: false })
    // Satellites open with the player, after it exists so they can dock beside it.
    const hidden = loadSettings().hiddenWindows ?? []
    for (const s of ordinarySatellites) if (!hidden.includes(s.hash)) s.wanted = true
    beginLaunch()
    for (const s of ordinarySatellites) if (!hidden.includes(s.hash)) openSatellite(s)
  })

  // Minimizing the player hides the satellites too; restoring it shows the ones that were visible.
  const hiddenByMinimize = new Set<Satellite>()
  w.on('minimize', () => {
    groupMinimized = true
    for (const s of satellites) {
      if (live(s.win) && s.win.isVisible()) {
        hiddenByMinimize.add(s)
        hideSatellite(s.win)
      }
    }
  })
  w.on('restore', () => {
    sync() // resync heights and docks after the minimize
    for (const s of [...hiddenByMinimize]) if (s !== jflap && s.wanted) showSatellite(s)
    groupMinimized = false
    if (hiddenByMinimize.has(jflap) && jflap.wanted) showSatellite(jflap)
    hiddenByMinimize.clear()
  })

  // Remember the bounds; skip while minimized (bounds can be bogus then).
  const persist = (): void => {
    if (w.isDestroyed() || w.isMinimized()) return
    const { x, y, width, height } = w.getNormalBounds()
    saveSettings({ window: { x, y, width, height } })
  }
  let timer: NodeJS.Timeout | undefined
  const persistSoon = (): void => {
    clearTimeout(timer)
    timer = setTimeout(persist, 500)
  }
  w.on('resize', persistSoon)
  w.on('move', persistSoon)
  // Docked windows follow the player live (our own nudges and snaps already synced); a user drag snaps when dropped.
  let fprev = w.getBounds()
  const followPlayer = (): void => {
    const now = w.getBounds()
    const prev = fprev
    const resized = now.width !== prev.width || now.height !== prev.height
    fprev = now
    if (w.isMinimized() || isOwn(w, true)) return
    userChanged('player')
    // Locked: a resize is applied to the whole group when it ends (settleLocked); a drag moves the group (lockedDrag).
    // macOS has no move events mid-drag and carries the docked windows as child windows, so sync() stays there.
    if (locked && !resized && process.platform !== 'darwin') return lockedDrag('player', prev)
    if (!(locked && resized)) syncKeepTop()
  }
  w.on('resize', followPlayer)
  w.on('move', followPlayer)
  // A drop or the end of a resize snaps the player and fits its group onto the screen.
  let last = w.getBounds()
  const settlePlayer = (): void => {
    const b = w.getBounds()
    const prev = last
    last = b
    if (w.isMinimized() || isOwn(w, true)) return
    if (b.width !== prev.width || b.height !== prev.height) {
      resizedSinceSettle = true
      if (!resizeFrom.has('player')) resizeFrom.set('player', prev)
    }
    settleSoon('player')
  }
  w.on('move', settlePlayer)
  w.on('resize', settlePlayer)
  w.on('close', () => {
    clearTimeout(timer)
    persist()
    // A hidden satellite window must not keep the app alive; destroy() skips its close handler,
    // so save its bounds here instead of relying on the debounced save.
    for (const s of satellites) {
      if (!live(s.win)) continue
      clearTimeout(s.timer)
      persistSatellite(s)
      s.win.destroy()
    }
  })
  w.on('system-context-menu', (e) => e.preventDefault())
  w.on('maximize', () => w.unmaximize()) // Linux ignores maximizable:false; nothing may maximize
  w.on('closed', () => {
    win = null
  })
  // A dead or reloading UI can't stop the tape-motor loop itself.
  const stopMotor = (): void => sidecar.send({ v: 1, type: 'stopSound', name: 'motor' })
  w.on('closed', stopMotor)
  w.webContents.on('render-process-gone', stopMotor)
  w.webContents.on('did-start-loading', stopMotor)
  w.webContents.on('did-finish-load', () => {
    sidecar.resendState(w)
    replayPlayingAlbum(w)
    if (albumArtwork.event) w.webContents.send(IPC.event, albumArtwork.event)
    w.webContents.send(IPC.windowLocked, locked)
  })
  // Right-click anywhere on the player: native menu to show or hide the other windows (a closed one only hides).
  installEditMenu(w, () => {
    const menuSatellites = ordinarySatellites
    const items = menuSatellites.map((s) => ({ label: s.title.replace('Cassette Player: ', ''), visible: live(s.win) && s.win.isVisible() }))
    const toggle = (i: number, show: boolean): void => {
      const s = menuSatellites[i]
      if (show) openSatellite(s)
      else s.win?.close()
    }
    const boost = { db: loadSettings().options?.boostDb ?? 0, set: (boostDb: number) => sidecar.send({ v: 1, type: 'setBoost', boostDb }) }
    const playing = nowPlaying
    const editAction = playing && rackFile.entries.some((x) => x.dir === playing) ? () => openAlbumEdit(playing) : undefined
    Menu.buildFromTemplate(contextMenu(items, toggle, { reset: () => void resetWindows(), fillGaps: fillGapsAction, toggleLock: () => setLocked(!locked), openFile: () => w.webContents.send(IPC.openRequest, 'file'), openAlbum: () => w.webContents.send(IPC.openRequest, 'album'), editAlbum: editAction, editCassetteFace: editAction ? () => openAlbumEdit(playing!, 'cassette') : undefined, resetPlayer: resetPlayerAction, settings: () => openInfoWindow('settings', w, devUrl), about: () => openInfoWindow('about', w, devUrl), donate: () => openInfoWindow('donate', w, devUrl) }, boost, locked, canLock(openIds(), docks))).popup({ window: w })
  })
  // A right-click on a drag region also fires 'system-context-menu' (Windows, Linux) first, on the button press: only
  // suppress the OS window menu there. A menu shown from it is closed by the release, and two menus left none open on Windows.
  w.on('system-context-menu', (e) => e.preventDefault())
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e, url) => {
    if (!devUrl || !url.startsWith(devUrl)) e.preventDefault()
  })
  if (devUrl) void w.loadURL(devUrl)
  else void w.loadFile(join(__dirname, '../renderer/index.html'))
}

// Winamp-style shade: roll the window up to its top bar (still docked) or restore it.
function toggleShade(s: Satellite, from?: Rect): void {
  if (s === jflap) return
  if (s === album) foldFlap()
  const w = s.win
  if (!live(w)) return
  const cur = from ?? w.getBounds()
  if (!s.shaded) {
    const { designW, barH } = SHADE[s.hash as keyof typeof SHADE]
    s.expanded = cur
    const r = shadedBounds(cur, designW, barH, s.free ? designW / s.aspect : undefined)
    s.shaded = true
    w.setAspectRatio(0) // the bar has its own shape; a shaded window is not resizable
    resizeFixed(w, r, [s.minWidth, r.height], false)
    // Windows keeps a window at least about 39 px tall, taller than a narrow window's bar: dock the height it really got.
    // (Linux applies bounds later, so getBounds() would still report the full size there.)
    const got = process.platform === 'win32' ? { ...r, height: Math.max(r.height, w.getBounds().height) } : r
    sync({ [s.hash]: got }) // windows docked below it move up
  } else {
    s.shaded = false
    // Limits may have changed while shaded (applyLimits): the restored size honours the current ones.
    const next = clampInto(clampToLimits(expandedAt(cur, s.expanded ?? cur), s.free ? null : s.aspect, s, s.extraH), screen.getDisplayMatching(cur).workArea)
    s.expanded = null
    w.setMaximumSize(s.maxWidth, s.maxHeight)
    resizeFixed(w, next, [s.minWidth, s.minHeight], true)
    lockAspect(w, s, next.height)
    sync({ [s.hash]: next }) // back to its size, docked
  }
  w.webContents.send(IPC.shaded, s.shaded)
}

function createSatellite(s: Satellite): BrowserWindow {
  const b = satelliteBounds(s)
  if (s !== jflap) Object.assign(s, limitsFor(s, areaOf(b)))
  const w = new BrowserWindow({
    ...(b.x !== undefined && b.y !== undefined ? { x: b.x, y: b.y } : { center: true }),
    width: b.width,
    height: b.height,
    minWidth: s.minWidth,
    minHeight: s.minHeight,
    maxWidth: s.maxWidth,
    maxHeight: s.maxHeight,
    useContentSize: true,
    frame: false,
    resizable: s !== jflap, // each window is resized on its own, keeping its design aspect unless it is free
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    // One taskbar icon for the app, and activating it brings every window forward: on Windows an owned window has no
    // taskbar button and rises with its owner; on Linux the taskbar folds a transient window into its main window
    // (KWin ignores skipTaskbar for XWayland windows). macOS has one Dock icon anyway, and a child window would move
    // with the player even when detached, so there only docked windows are children (parentDocked).
    ...(process.platform !== 'darwin' && live(win) && { parent: win }),
    title: s.title,
    transparent: true,
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  s.win = w
  installEditMenu(w)
  lockAspect(w, s)
  w.once('ready-to-show', () => {
    if (s.wanted) showSatellite(s)
  })
  w.on('system-context-menu', (e) => e.preventDefault())
  w.on('maximize', () => w.unmaximize()) // Linux ignores maximizable:false; nothing may maximize
  // Satellites have no taskbar entry: restore them; only ordinary satellites shade.
  w.on('minimize', () => {
    // Deferred: restoring inside the minimize event is unreliable.
    const normal = w.getNormalBounds() // restore() is async on Linux, so getBounds() right after could be stale
    // macOS can drop a restore that lands during its minimize animation, so retry until the window is back.
    let tries = 0
    const bringBack = (): void => {
      // Openbox minimizes a transient's whole group, player included: that is a minimize of the app, and restoring
      // the player brings this window back.
      if (!live(w) || !live(win) || win.isMinimized()) return
      if (w.isMinimized()) {
        // KWin under X11 leaves a restored window flagged minimized (isMinimized() stays true, size changes are
        // ignored); hiding and re-showing it clears that.
        if (process.platform === 'linux') {
          w.hide()
          w.showInactive()
        } else w.restore()
        if (++tries < 20) {
          setTimeout(bringBack, 150)
          return
        }
      }
      if (s === jflap) {
        if (!flap.state().open || !live(album.win) || !album.win.isVisible() || album.shaded) foldFlap()
        else deriveFlap()
      } else if (!s.shaded) toggleShade(s, normal)
    }
    setTimeout(bringBack, 0)
  })

  const persistSoon = (): void => {
    clearTimeout(s.timer)
    s.timer = setTimeout(() => persistSatellite(s), 500)
  }
  w.on('resize', persistSoon)
  w.on('move', persistSoon)
  // A user drag tears the window off its dock (windows docked to it come along); dropping it snaps and re-docks.
  // Still where its dock puts it: a late event of ours, or a size the OS clamped to the window's minimum. Only a
  // changed position is a drag.
  const atDock = (): boolean => {
    const rects = rectsNow()
    const at = layout(rects, docks)[s.hash]
    const cur = rects[s.hash]
    return !!docks[s.hash] && !!at && !!cur && Math.abs(at.x - cur.x) <= 1 && Math.abs(at.y - cur.y) <= 1
  }
  const ignored = (): boolean => gated() || isOwn(w) || busyElsewhere(s.hash) || !w.isVisible() || !live(win) || win.isMinimized() || atDock()
  let tearTimer: NodeJS.Timeout | undefined
  const dragged = (prev: Rect): void => {
    if (ignored()) return
    userChanged(s.hash)
    if (locked) return lockedDrag(s.hash, prev)
    if (!docks[s.hash]) {
      sync() // windows docked to it come along
      settleSoon(s.hash)
      return
    }
    // X11 window managers can report a bogus position for a moment (0,0 while reparenting a window being shown):
    // tear a docked window off only if it is still away from its dock a moment later.
    tearTimer ??= setTimeout(() => {
      tearTimer = undefined
      if (locked || ignored()) return
      docks[s.hash] = undefined
      sync()
      settleSoon(s.hash)
    }, 50)
  }
  // A user resize keeps the window docked: it is placed flush again (a drag on its docked edge grows it the other way),
  // windows docked to it follow, and it settles when the resize ends. A move without a size change is a drag.
  let last = { x: b.x ?? 0, y: b.y ?? 0, width: b.width, height: b.height }
  let resizedAt = 0
  const changed = (): void => {
    const now = w.getBounds()
    if (s === jflap) {
      const prev = last
      last = now
      if (isOwn(w) || !w.isVisible() || !live(album.win)) return
      // Delegate the native strip drag to the album; pages never join the drag region.
      const old = album.win.getBounds()
      const next = { ...old, x: old.x + now.x - prev.x, y: old.y + now.y - prev.y }
      programmatic(album.win, next)
      if (locked) lockedDrag('album', old)
      else { docks.album = undefined; sync({ album: next }); settleSoon('album') }
      deriveFlap(next)
      return
    }
    const prev = last
    last = now
    const resized = now.width !== prev.width || now.height !== prev.height
    if (resized) resizedAt = Date.now()
    // One change can come as a move and a resize event.
    if (Date.now() - resizedAt > 100) return dragged(prev)
    if (gated() || isOwn(w, true) || busyElsewhere(s.hash) || s.shaded || !w.isVisible() || !live(win) || win.isMinimized()) return
    if (resized && !resizeFrom.has(s.hash)) resizeFrom.set(s.hash, prev)
    userChanged(s.hash)
    resizedSinceSettle = true
    if (!locked) sync() // locked: the group is scaled when the resize ends (settleLocked)
    settleSoon(s.hash)
  }
  w.on('move', changed)
  w.on('resize', changed)
  // Closing only hides (and is remembered across launches): the window is reopened from the player's right-click menu
  // and keeps its state. Quitting must still close it.
  w.on('close', (e) => {
    clearTimeout(s.timer)
    if (s === jflap && !quitting) { e.preventDefault(); foldFlap(true); return }
    persistSatellite(s)
    if (!quitting) {
      e.preventDefault()
      docks = dockWithout(rectsNow(), docks, s.hash) // what docked through it re-anchors to a neighbour
      hideSatellite(w)
      saveSettings({ hiddenWindows: setHidden(loadSettings().hiddenWindows, s.hash, true) })
    }
  })
  w.on('closed', () => {
    s.win = null
    s.shaded = false
    s.expanded = null
  })
  w.webContents.on('did-finish-load', () => {
    sidecar.resendState(w)
    replayPlayingAlbum(w)
    if (albumArtwork.event) w.webContents.send(IPC.event, albumArtwork.event)
    if (s !== jflap) w.webContents.send(IPC.shaded, s.shaded)
    pushFlap()
    w.webContents.send(IPC.windowLocked, locked)
  })
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e, url) => {
    if (!devUrl || !url.startsWith(devUrl)) e.preventDefault()
  })
  if (devUrl) void w.loadURL(`${devUrl}#${s.hash}`)
  else void w.loadFile(join(__dirname, '../renderer/index.html'), { hash: s.hash })
  return w
}

// Create the satellite on first use (it shows itself on ready-to-show), or show it if it already exists.
function openSatellite(s: Satellite): void {
  s.wanted = true
  userOpen.set()
  if (s !== jflap) saveSettings({ hiddenWindows: setHidden(loadSettings().hiddenWindows, s.hash, false) })
  if (!live(s.win)) createSatellite(s)
  else showSatellite(s)
}

// Save the bounds we just set (getBounds() can still report the old ones on Linux).
function saveRects(rects: Record<string, Rect>): void {
  const st: Record<string, Rect> = {}
  if (rects.player) st.window = rects.player
  for (const s of ordinarySatellites) if (s.key && rects[s.hash]) st[s.key] = rects[s.hash]
  saveSettings(st)
}

// Right-click > Windows > Reset Windows: what a first launch gives. Every side window is unshaded, shown and sized to the
// player's height (its design shape), the player takes the default size on its display, and the default docks are laid out.
async function resetWindows(): Promise<void> {
  if (!live(win) || win.isMinimized()) return
  foldFlap()
  docks = { ...DEFAULT_DOCKS } // before anything is shown or unshaded, so none of it lays out against the old docks
  for (const s of ordinarySatellites) if (s.shaded) toggleShade(s)
  for (const s of ordinarySatellites) s.wanted = true
  beginLaunch()
  for (const s of ordinarySatellites) openSatellite(s)
  // A window never created before is built now and shown on its ready-to-show (which docks it): lay out once all are up.
  for (let i = 0; i < 100 && ordinarySatellites.some((s) => !live(s.win) || !s.win.isVisible()); i++) await new Promise((r) => setTimeout(r, 50))
  if (!live(win) || win.isMinimized()) return
  const p = win.getBounds()
  const area = screen.getDisplayMatching(p).workArea
  // The rack must span album-to-playlist-edge, but its width limit is maxHeight * aspect: stay a little under the maximum height so it fits.
  const height = Math.min(defaultPlayerHeight(area, ASPECT + PL_ASPECT + PD_ASPECT, 2), Math.floor(0.97 * limitsFor(rack, area).maxHeight))
  const size = (s: Satellite): { width: number; height: number } => {
    const l = limitsFor(s, area)
    return sizeAt(s, Math.min(l.maxHeight, Math.max(l.minHeight, height)), l.minWidth)
  }
  const laid = resetRects({ player: { width: Math.round(height * ASPECT), height }, playlist: size(playlist), album: size(album), rack: size(rack), power: size(power) }, p, limitsFor(rack, area).maxWidth)
  const { dx, dy } = fitGroup(Object.values(laid), area)
  for (const [id, r] of Object.entries(laid)) {
    const at = { ...r, x: r.x + dx, y: r.y + dy }
    laid[id] = at
    const w = windowOf(id)
    // Always set (never skip on getBounds() equality): Linux can report stale bounds right after a window is shown.
    if (live(w)) resizeFixed(w, at)
  }
  parentDocked()
  saveRects(laid)
}

// Right-click > Windows > Fill Gaps: the free windows (playlist, rack) of the player's group grow into the empty space
// inside the group's bounding box, then the docks are read back from the new geometry (as after a drop).
function fillGapsAction(): void {
  if (!live(win) || win.isMinimized()) return
  const group = subtree(docks, 'player')
  const now = rectsNow()
  // A shaded window stays in `rects` (at its bar) as an obstacle, but is never grown.
  const rects = Object.fromEntries(Object.entries(now).filter(([id]) => group.has(id)))
  const free = ['playlist', 'rack'].filter((id) => rects[id] && !satellites.find((s) => s.hash === id)?.shaded)
  const limits: Record<string, Limits> = Object.fromEntries(satellites.filter((s) => s.free).map((s) => [s.hash, s as Limits]))
  const grown = fillGaps(rects, free, limits)
  if (!Object.keys(grown).length) return
  const merged = { ...now, ...grown }
  const next = inferDocks(merged, ['player', ...satellites.map((s) => s.hash)])
  for (const s of satellites) if (!merged[s.hash]) next[s.hash] = docks[s.hash]
  docks = next
  const placed = sync(merged)
  parentDocked()
  saveRects(placed)
}

// Dev gets its own profile so a running dev session and an installed build don't share the
// single-instance lock (one would silently quit).
if (!app.isPackaged) app.setPath('userData', app.getPath('userData') + '-dev')

// Docking needs window positions, which native Wayland does not give apps: relaunch once on XWayland (platform.ts).
const relaunch = x11Relaunch(process.platform, process.env, process.argv, process.execPath)
if (relaunch) {
  app.relaunch(relaunch)
  app.exit(0)
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  ipcMain.on(IPC.command, async (e, cmd: unknown) => {
    if (fromInfoWindow(e)) {
      const { infoCommand } = await import('./infoCommand')
      const safe = infoCommand(cmd)
      if (safe) sidecar.send(safe)
      return
    }
    if (!fromAppWindow(e) || isFrom(jflap.win, e)) return
    if (!isValidCommand(cmd)) {
      console.warn('[main] dropped invalid command', cmd)
      return
    }
    const command = cmd as Command
    const mixtape = mixtapeStore.list().find(m => m.id === nowPlaying)
    if (mixtape && blocksMixtapePlayback(mixtape.paths, command.type, existsSync)) {
      const message = !mixtape.paths.length ? 'This Mixtape is empty. Add tracks to play it.' : 'No Mixtape files can be played. Check their file paths.'
      for (const w of allWindows()) w.webContents.send(IPC.event, { v: 1, type: 'error', code: 'file_not_found', message })
      return
    }
    if (command.type === 'unload') return resetPlayerAction() // same path as the menu's Reset player: also forgets the session
    sidecar.send(command)
  })
  ipcMain.handle(IPC.openDialog, async (e): Promise<string | null> => {
    const parent = BrowserWindow.fromWebContents(e.sender) ?? win
    if (!fromAppWindow(e) || !parent) return null
    const r = await dialog.showOpenDialog(parent, {
      defaultPath: lastOpenDir(),
      properties: ['openFile'],
      filters: [{ name: 'Audio', extensions: [...SUPPORTED_EXTENSIONS] }]
    })
    const file = r.canceled ? null : (r.filePaths[0] ?? null)
    if (file) saveSettings({ lastOpenDir: dirname(file) })
    return file
  })
  ipcMain.handle(LYRICS_IPC.pick, async (e): Promise<string | null> => {
    if (!isFrom(album.win, e) || !live(album.win)) throw new Error('Open lyrics from the Album window.')
    const path = sidecar.currentTrackPath()
    if (!path) throw new Error('Load a track before importing lyrics.')
    const result = await dialog.showOpenDialog(album.win, {
      defaultPath: pickerDir({ albumDir: dirname(path), lastOpenDir: lastOpenDir(), exists: existsSync }),
      properties: ['openFile'],
      filters: [{ name: 'Lyrics', extensions: ['lrc', 'txt'] }]
    })
    if (result.canceled || !result.filePaths[0]) return null
    try { return await readLyricsFile(result.filePaths[0]) }
    catch (error) { throw new Error(`Cannot load lyrics: ${(error as Error).message}`, { cause: error }) }
  })
  ipcMain.handle(LYRICS_IPC.save, async (e, text: unknown): Promise<void> => {
    if (!isFrom(album.win, e)) throw new Error('Save lyrics from the Album window.')
    await sidecar.saveLyrics(text)
  })
  ipcMain.handle(IPC.openFolderDialog, async (e): Promise<string | null> => {
    const parent = BrowserWindow.fromWebContents(e.sender)
    if (!fromAppWindow(e) || !parent) return null
    const r = await dialog.showOpenDialog(parent, { defaultPath: lastOpenDir(), properties: ['openDirectory'] })
    const dir = r.canceled ? null : (r.filePaths[0] ?? null)
    if (dir) saveSettings({ lastOpenDir: dirname(dir) })
    return dir
  })
  ipcMain.handle(IPC.getVisualizerMode, (e) => (fromAppWindow(e) && loadSettings().visualizerMode) || 'bars')
  ipcMain.on(IPC.setVisualizerMode, (e, m: unknown) => {
    const mode = parseVisualizerMode(m)
    if (fromAppWindow(e) && mode) saveSettings({ visualizerMode: mode })
  })
  ipcMain.handle(IPC.editPlayingAlbum, (e, section?: unknown) => editPlayingAlbum(fromAppWindow(e), live(win) && editPlayback.path !== null, nowPlaying, rackFile.entries, (dir) => openAlbumEdit(dir, section === 'cassette' ? 'cassette' : undefined)))
  // Same test as editPlayingAlbum, without opening: the cassette menu greys its edit entries with it.
  ipcMain.handle(IPC.canEditPlayingAlbum, (e) => editPlayingAlbum(fromAppWindow(e), live(win) && editPlayback.path !== null, nowPlaying, rackFile.entries, () => {}))
  ipcMain.handle(IPC.getFlapTextSize, (e) => isFrom(jflap.win, e) ? parseFlapTextSize(loadSettings().flapTextSize) : parseFlapTextSize(undefined))
  ipcMain.on(IPC.setFlapTextSize, (e, step: unknown) => {
    if (isFrom(jflap.win, e)) saveSettings({ flapTextSize: parseFlapTextSize(step) })
  })
  ipcMain.handle(IPC.getLyricsSize, (e) => fromAppWindow(e) ? parseLyricsSize(loadSettings().lyricsSize) : 0)
  ipcMain.on(IPC.setLyricsSize, (e, step: unknown) => {
    if (fromAppWindow(e)) saveSettings({ lyricsSize: parseLyricsSize(step) })
  })
  ipcMain.handle(IPC.getLocked, (e) => fromAppWindow(e) && locked)
  ipcMain.handle(IPC.rackGet, (e) => (fromAppWindow(e) ? view(rackFile, nowPlaying) : null))
  // Row menus use saved Mixtape names and never send audio through the renderer.
  ipcMain.handle(IPC.mixtapeList, (e) => fromAppWindow(e) ? mixtapeStore.list().map(({ id, name }) => ({ id, name })) : [])
  ipcMain.handle(IPC.mixtapeAddTrack, (e, path: unknown, id: unknown) => {
    if (!fromAppWindow(e)) throw Error('Unavailable outside an app window')
    if (typeof path !== 'string' || (id !== null && typeof id !== 'string')) throw Error('Invalid Mixtape addition')
    const updated = mixtapeStore.addTrack(path, id)
    setRack(syncMixtapeRack(rackFile, mixtapeStore.list()))
    publishMixtapeRows(updated.id)
  })
  ipcMain.handle(MIXTAPE_EDIT_IPC.mixtapeMissingPaths, (e, id: unknown) => {
    if (!fromAppWindow(e) || typeof id !== 'string') return []
    const m = mixtapeStore.list().find(m => m.id === id)
    return missingMixtapePaths(m?.paths ?? [], existsSync)
  })
  ipcMain.handle(MIXTAPE_EDIT_IPC.mixtapeEditRows, (e, id: unknown, edit: MixtapeRowEdit) => {
    if (!fromAppWindow(e) || e.sender !== playlist.win?.webContents) throw Error('Edit Mixtapes in the playlist window')
    if (typeof id !== 'string') throw Error('Invalid Mixtape')
    const before = mixtapeStore.list().find(m => m.id === id)
    if (!before) throw Error('Mixtape not found')
    const updated = mixtapeStore.editRows(id, edit)
    const commands = editPlaybackCommands(before.paths, updated.paths, nowPlaying === id ? editPlayback : null, existsSync)
    publishMixtapeRows(id)
    setRack(syncMixtapeRack(rackFile, mixtapeStore.list()))
    if (commands.some(c => c.type === 'loadPaths')) pendingMixtape = id
    for (const c of commands) sidecar.send(c)
  })
  const doubleClickMs = readDoubleClickMs()
  ipcMain.handle(IPC.doubleClickMs, (e) => (fromAppWindow(e) ? doubleClickMs : DOUBLE_CLICK_FALLBACK_MS))
  ipcMain.handle(IPC.rackTracks, async (e, arg: unknown) => {
    const dir = dirArg(arg)
    if (!fromAppWindow(e) || !dir || !rackFile.entries.some((x) => x.dir === dir)) return null
    const mixtape = mixtapeStore.list().find(m => m.id === dir)
    if (mixtape) return previewMixtape(mixtape)
    if (rackFile.entries.find(x => x.dir === dir)?.kind === 'mixtape') return null
    // The preview lists tracks only, so don't ship the (up to ~10 MB) cover data URL to the renderer.
    if (existsSync(dir)) return previewScans.request(dir).then((a) => a && { ...a, cover: null })
    setRack(remove(rackFile, dir))
    return null
  })
  ipcMain.on(IPC.rackPlay, async (e, arg: unknown, trackIndex: unknown) => {
    const dir = dirArg(arg)
    const index = indexArg(trackIndex)
    const entry = rackFile.entries.find((x) => x.dir === dir)
    if (!fromAppWindow(e) || !dir || !entry) return
    if (entry.kind === 'mixtape') {
      const mixtape = mixtapeStore.list().find(m => m.id === dir)
      if (!mixtape) return
      sessionAlbum = playingMixtapeAlbum(nowPlaying === dir && sessionAlbum ? sessionAlbum : mixtapeAlbum(mixtape), mixtape, customCover(dir))
      nowPlaying = dir
      publishMixtapeRows(dir) // retain every stored row even if the engine cannot play any of them
      if (!mixtape.paths.length) {
        sidecar.send({ v: 1, type: 'stop' })
        return rackNotice('This Mixtape is empty. Add tracks to play it.')
      }
      const cmds = mixtapePlayCommands(mixtape, index ?? resumePlan(entry.resume, mixtape.paths))
      pendingMixtape = dir
      restoreLeft = cmds.length > 1 ? cmds.length - 1 : 0
      for (const c of cmds) sidecar.send(c)
      return
    }
    if (missingRackFolder(entry, existsSync)) return setRack(remove(rackFile, dir))
    pendingMixtape = null
    // Scan to clamp an explicit track or find the saved resume path; a failed scan leaves the engine to scan again.
    const album = index !== undefined || entry.resume ? await previewScans.request(dir).catch(() => null) : null
    if (!rackFile.entries.some((x) => x.dir === dir)) return // cleared or removed during the scan
    const cmds = rackPlayCommands(dir, index ?? resumePlan(entry.resume, album?.tracks.map((t) => t.path) ?? []), album?.tracks.length)
    restoreLeft = cmds.length > 1 ? cmds.length - 1 : 0 // the paused load's (and seek's) states, as in a session restore
    for (const c of cmds) sidecar.send(c)
  })
  let importing = false // one import at a time; a second one while the first runs is refused
  ipcMain.on(IPC.rackAdd, async (e, arg: unknown) => {
    const dirs = dirsArg(arg)
    if (!fromAppWindow(e) || !dirs) return
    const notice = (msg: string): void => { if (live(rack.win)) rack.win.webContents.send(IPC.rackNotice, msg) }
    if (importing) return notice(IMPORT_BUSY)
    importing = true
    try {
      // Every album folder under the chosen ones (async, bounded walk that never throws). Each scan answers albumInfo,
      // which records it; the rack dedupes by folder, so only folders not yet on the rack count as added.
      const found = await walkAlbums(dirs)
      if (found.symlinkRoot) return notice(SYMLINK_ROOT)
      const added = found.albums.filter((d) => !rackFile.entries.some((x) => x.dir === d)).length
      notice(importMessage({ ...found, added, unreadable: found.unreadable.length }))
      // Sorted walk + one scan at a time: albumInfo replies (and so new spines) arrive in the same order every run.
      const scan = async (d: string): Promise<boolean> => { const before = importAnswers; await importScans.request(d); return importAnswers > before }
      if (!(await scanInOrder(found.albums, scan))) notice(IMPORT_STALLED)
    } finally { importing = false }
  })
  ipcMain.on(IPC.rackReorder, (e, arg: unknown) => {
    const dirs = dirsArg(arg)
    if (fromAppWindow(e) && dirs) setRack(reorder(rackFile, dirs))
  })
  ipcMain.on(IPC.rackMenu, (e, arg: unknown) => {
    const w = BrowserWindow.fromWebContents(e.sender)
    if (!fromAppWindow(e) || !w) return
    const dir = dirArg(arg)
    const hasDir = dir !== null && rackFile.entries.some((x) => x.dir === dir)
    const template = rackMenuTemplate(rackFile.sort, hasDir, rackFile.entries.length, {
      setSort: (s) => setRack(setSort(rackFile, s)),
      remove: async () => {
        if (!dir) return
        const mixtape = mixtapeStore.list().find(m => m.id === dir)
        if (!mixtape) { setRack(remove(rackFile, dir)); return }
        try {
          const removed = await removeMixtape(mixtape, async name => {
            const result = await dialog.showMessageBox(w, {
              type: 'warning', buttons: ['Cancel', 'Delete Mixtape'], defaultId: 0, cancelId: 0,
              message: `Delete “${name}”?`, detail: 'This deletes the Mixtape and its track list. Your audio files are not deleted.'
            })
            return result.response === 1
          }, id => mixtapeStore.delete(id))
          if (removed) setRack(remove(rackFile, dir))
        } catch { rackNotice('The Mixtape could not be deleted. Please try again.') }
      },
      edit: () => dir && openAlbumEdit(dir),
      clear: async () => {
        if (clearing) return
        clearing = true
        const n = rackFile.entries.length
        try {
          const r = await dialog.showMessageBox(w, {
            type: 'warning', buttons: ['Cancel', 'Clear All'], defaultId: 0, cancelId: 0,
            message: 'Clear the cassette rack?',
            detail: `This removes all ${n} cassettes and their saved playback progress (track and time), including all Mixtapes and their track lists. Your music files are not deleted.`
          })
          if (r.response !== 1) return
          // One atomic store replacement before removing the spines, so a failed save keeps them available.
          mixtapeStore.clear()
          clearedAlbum = nowPlaying
          setRack(clear(rackFile))
          session = undefined
          saveSettings({ session }) // JSON drops the undefined key; playback itself is untouched
        } catch {
          rackNotice('The rack could not be cleared. Please try again.')
        } finally {
          clearing = false
        }
      }
    })
    Menu.buildFromTemplate(template).popup({ window: w })
  })
  ipcMain.on(IPC.openAlbumEdit, (e, arg: unknown) => {
    const dir = dirArg(arg)
    if (fromAppWindow(e) && dir) openAlbumEdit(dir)
  })
  ipcMain.handle(IPC.getAlbumEdit, (e) => (fromEditWindow(e) && editDir ? editStateFor(editDir) : null))
  ipcMain.handle(IPC.pickAlbumCover, (e) => (fromEditWindow(e) && live(editWin) ? pickAlbumCover(editWin) : null))
  ipcMain.handle(IPC.saveAlbumEdit, async (e, arg: unknown) => {
    if (!fromEditWindow(e)) throw new Error('not allowed')
    try {
      await saveAlbumEdit(arg)
    } catch (err) {
      console.warn('[main] album edit not saved:', err)
      throw err // the dialog shows why
    }
  })
  ipcMain.handle(IPC.setAlbumCover, (e, clear: unknown) => (fromAppWindow(e) ? setAlbumCover(BrowserWindow.fromWebContents(e.sender)!, clear === true) : { ok: false }))
  ipcMain.on(IPC.closeAlbumEdit, (e) => {
    if (fromEditWindow(e)) editWin?.close()
  })
  ipcMain.handle(IPC.jFlapEditImage, (e, arg: unknown) => images.pick(arg, isFrom(jflap.win, e), async () => {
    const page = flapState().pages[(arg as { index: number }).index]
    if (page?.type !== 'image' || !FLAP_IMAGE_NAME.test(page.source)) throw Error('This image is missing. Choose another image.')
    const source = readFileSync(join(flapImageDir(), page.source))
    const image = nativeImage.createFromBuffer(source)
    if (image.isEmpty()) throw Error('This image is missing. Choose another image.')
    validateFlapImage('source.jpg', source.length, image.getSize())
    const crop = storedImageCrop(image.getSize(), page.crop)
    return { source, size: image.getSize(), crop, jpeg: image.crop(crop).toJPEG(90) }
  }))
  ipcMain.handle(IPC.jFlapPickImage, (e, arg: unknown) => images.pick(arg, isFrom(jflap.win, e), async () => {
    if (!live(jflap.win)) return null
    const r = await dialog.showOpenDialog(jflap.win, imagePickOptions({ albumDir: flap.state().dir, lastOpenDir: lastOpenDir(), lastImageDir: loadSettings().lastImageDir, exists: existsSync }))
    const file = r.canceled ? null : r.filePaths[0]
    if (!file) return null
    const stat = statSync(file, { throwIfNoEntry: false })
    if (!stat?.isFile()) throw new Error('That image file could not be read. Choose another image.')
    validateFlapImage(file, stat.size)
    const image = nativeImage.createFromPath(file)
    if (image.isEmpty() && /\.webp$/i.test(file)) {
      const webp = readFileSync(file)
      validateFlapImage(file, webp.length)
      saveSettings({ lastImageDir: dirname(file) })
      return { webp }
    }
    if (image.isEmpty()) throw new Error('That image could not be read. Choose a JPG, PNG or WebP image.')
    const processed = processFlapImage(image)
    saveSettings({ lastImageDir: dirname(file) })
    return processed
  }))
  ipcMain.handle(IPC.jFlapDecodeImage, (e, arg: unknown) => images.decoded(arg, isFrom(jflap.win, e), bytes => {
    const image = nativeImage.createFromBuffer(Buffer.from(bytes))
    if (image.isEmpty()) throw new Error('That image could not be read. Choose another image.')
    return processFlapImage(image)
  }))
  ipcMain.handle(IPC.jFlapSaveImage, (e, arg: unknown) => {
    const plan = images.plan(arg, isFrom(jflap.win, e), (source, crop) => {
      let image = nativeImage.createFromBuffer(Buffer.from(source)).crop(crop)
      if (crop.width > 1000) image = image.resize({ width: 1000, height: 1000, quality: 'best' })
      return image.toJPEG(90)
    })
    saveFlapImage(rackFile, flap.state(), (arg as { index: number }).index, plan.page, (file) => {
      mkdirSync(flapImageDir(), { recursive: true })
      for (const write of plan.writes) atomicFile(join(flapImageDir(), write.name), write.bytes)
      // Persist exactly once, before publishing or discarding the pending image.
      setRack(file, true)
    })
    images.discard()
    flap.saved()
    deriveFlap(undefined, true)
    pushFlap()
  })
  ipcMain.handle(IPC.jFlapSaveText, (e, arg: unknown) => {
    const next = saveFlapText(rackFile, flap.state(), isFrom(jflap.win, e), arg)
    setRack(next, true)
    images.discard()
    flap.saved()
    deriveFlap(undefined, true)
    pushFlap()
  })
  ipcMain.handle(IPC.moveJFlapPage, (e, arg: unknown) => {
    const state = flap.state()
    const request = parseFlapMove(arg, state, isFrom(jflap.win, e))
    const next = moveFlapPage(rackFile, state, true, request.index, request.delta)
    setRack(next, true)
    images.discard()
    flap.saved()
    deriveFlap(undefined, true)
    pushFlap()
  })
  ipcMain.handle(IPC.jFlapSaveAccent, (e, arg: unknown) => {
    const next = saveFlapAccent(rackFile, flap.state(), isFrom(jflap.win, e), arg)
    setRack(next, true)
    pushFlap()
  })
  ipcMain.handle(IPC.jFlapSaveTheme, (e, arg: unknown) => {
    setRack(saveFlapTheme(rackFile, flap.state(), isFrom(jflap.win, e), arg), true)
    pushFlap()
  })
  ipcMain.handle(IPC.lyricsSaveTheme, (e, arg: unknown) => {
    setRack(saveLyricsTheme(rackFile, flap.state(), isFrom(album.win, e), arg), true)
    pushFlap()
  })
  ipcMain.handle(IPC.jFlapGet, (e) => (isFrom(album.win, e) || isFrom(jflap.win, e) ? flapState() : null))
  ipcMain.on(IPC.jFlapToggle, (e) => {
    if (!isFrom(album.win, e) || !live(album.win) || !album.win.isVisible() || album.shaded) return
    targetFlap()
    if (flap.state().open) { foldFlap(true); return }
    clearTimeout(flapHideTimer)
    cancelFlapResize()
    flap.toggle()
    if (flap.state().open) {
      const ordinary = layout(rectsNow(), docks)
      flapAnchor = ordinary.album
      fitPlayerGroup(ordinary)
      openSatellite(jflap)
    }
    pushFlap()
  })
  ipcMain.on(IPC.jFlapFold, (e) => {
    if (isFrom(album.win, e) || isFrom(jflap.win, e)) foldFlap(true)
  })
  ipcMain.on(IPC.jFlapMotion, (e, reduced: unknown) => {
    if (!isFrom(jflap.win, e) || typeof reduced !== 'boolean') return
    flapReducedMotion = reduced
    if (reduced) {
      clearTimeout(flapHideTimer)
      cancelFlapResize()
      if (flap.state().open) deriveFlap()
      else if (live(jflap.win)) hideSatellite(jflap.win)
    }
  })
  ipcMain.on(IPC.jFlapReveal, (e, reveal: unknown, revision: unknown) => {
    if (!isFrom(jflap.win, e) || typeof reveal !== 'boolean' || typeof revision !== 'number') return
    const count = flapState().pages.length
    if (!canRevealFlap(count) || !flap.reveal(reveal, revision)) return
    images.discard()
    deriveFlap(undefined, true)
    pushFlap()
  })
  ipcMain.on(IPC.jFlapEntry, (e, kind: unknown, revision: unknown) => {
    if (!isFrom(jflap.win, e) || (kind !== null && kind !== 'image' && kind !== 'text') || typeof revision !== 'number') return
    if (flap.begin(kind, revision)) { images.discard(); pushFlap() }
  })
  ipcMain.on(IPC.showPlaylist, (e) => {
    if (!fromAppWindow(e)) return
    openSatellite(playlist)
    if (live(playlist.win)) playlist.win.focus()
  })
  ipcMain.on(IPC.toggleShade, (e) => {
    if (!fromAppWindow(e)) return
    const s = satellites.find((x) => live(x.win) && e.sender === x.win.webContents)
    if (s) toggleShade(s)
  })
  ipcMain.on(IPC.minimize, (e) => {
    if (fromAppWindow(e)) BrowserWindow.fromWebContents(e.sender)?.minimize()
  })
  ipcMain.on(IPC.quit, (e) => {
    if (fromAppWindow(e)) app.quit()
  })
  ipcMain.on(IPC.close, (e) => {
    if (fromAppWindow(e) || fromInfoWindow(e)) BrowserWindow.fromWebContents(e.sender)?.close()
  })
  // About / Donate / Settings dialogs (aboutWindow.ts) may close themselves and use the sound settings; nothing else.
  ipcMain.on(IPC.openDonate, (e) => {
    if (fromInfoWindow(e) && live(win)) openInfoWindow('donate', win, devUrl)
  })
  ipcMain.handle(IPC.getSound, (e) => (fromAppWindow(e) || fromInfoWindow(e) ? loadSettings().sound ?? DEFAULT_SOUND : DEFAULT_SOUND))
  ipcMain.on(IPC.setSound, (e, arg: unknown) => {
    const sound = fromAppWindow(e) || fromInfoWindow(e) ? parseSoundSettings(arg) : undefined
    if (!sound) return
    saveSettings({ sound })
    sidecar.setSoundVolume(engineSoundVolume(sound))
    for (const w of [...allWindows(), ...infoWindows()]) w.webContents.send(IPC.soundChanged, sound)
  })

  // macOS: a Dock icon click with no window in front brings the player (and so every window) back.
  app.on('activate', () => {
    if (!live(win)) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.on('before-quit', () => {
    quitting = true
    if (restoreLeft === 0) {
      saveSession() // mid-restore the files still hold the right spot
      saveRack(rackFile)
    }
    sidecar.stop()
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(() => {
    mixtapeStore = new MixtapeStore(join(app.getPath('userData'), 'mixtapes.json'))
    rackFile = syncMixtapeRack(loadRack(), mixtapeStore.list())
    createWindow()
    // Locked: keep the whole group on screen by moving it (never pulling windows apart).
    const onDisplays = (): void => {
      // applyLimits already fitted the group when it had to resize it; a second fit on stale Linux bounds could undo that.
      if (!applyLimits() && locked) fitPlayerGroup(sync())
    }
    screen.on('display-metrics-changed', onDisplays)
    screen.on('display-added', onDisplays)
    screen.on('display-removed', onDisplays)
    session = loadSettings().session
    sidecar.setSoundVolume(engineSoundVolume(loadSettings().sound ?? DEFAULT_SOUND)) // kept by Sidecar and re-sent on every restart
    sidecar.start()
    // Resolve Mixtape ids through the store; missing albums, files and deleted lists are forgotten.
    const cmds = session ? restoreCommands(session, mixtapeStore.list(), existsSync) : []
    if (session && cmds.length) {
      pendingMixtape = cmds[0].type === 'loadPaths' ? session.album : null
      restoreLeft = cmds.length
      for (const c of cmds) sidecar.send(c)
    } else if (session) {
      session = undefined
      saveSettings({ session }) // JSON drops the undefined key
    }
  })
}
