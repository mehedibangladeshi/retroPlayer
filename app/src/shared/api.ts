import type { LyricsThemeSave } from './lyricsTheme'
import type { FlapAccentSave, FlapThemeSave, FlapEntry, FlapState, FlapTextSave, FlapImageScope, FlapImageSave, FlapImagePick, FlapImageChoice, FlapImageDecode } from './jFlap'
import type { Album, Command, EngineEvent } from './protocol'
import type { AlbumCustom, AlbumEditCustom, RackState } from './rack'
import type { CassetteDesign } from './cassettes'
import type { SoundSettings } from './soundSettings'
export type VisualizerMode = 'bars' | 'wave'
export const parseVisualizerMode = (v: unknown): VisualizerMode | undefined => (v === 'bars' || v === 'wave' ? v : undefined)
// Shared by main and the renderer's edit-section navigation.
export const EDIT_SECTIONS = ['cover', 'colours', 'title', 'cassette'] as const
export type EditSection = typeof EDIT_SECTIONS[number]
export const BLANK_ALBUM_TITLE = 'Title cannot be blank.'
/** The Album Edit dialog's target. cover is the saved custom cover if set, else the folder's; defaultCover is the folder's. */
export interface AlbumEditState { dir: string; defaultText: string; cover: string | null; defaultCover: string | null; design: CassetteDesign | null; custom: AlbumCustom; section?: EditSection; kind?: 'mixtape' }
/** custom.cover is ignored by main: a new cover is named only through coverToken (from pickAlbumCover). */
export interface AlbumEditSave { dir: string; design: CassetteDesign; custom: AlbumEditCustom; coverToken?: string; clearCover?: boolean }
export type MixtapeRowEdit = { type: 'remove'; index: number } | { type: 'move'; index: number; to: number }
export const MIXTAPE_EDIT_IPC = { mixtapeEditRows: 'mixtape:editRows', mixtapeMissingPaths: 'mixtape:missingPaths' } as const
export type CassetteMenuId = 'face' | 'edit' | 'album' | 'file'
/** The cassette click menu. The two edit entries need the playing album on the rack; importing always works. */
export function cassetteMenu(canEdit: boolean): { id: CassetteMenuId; label: string; enabled: boolean }[] {
  return [
    { id: 'face', label: 'Change Cassette face…', enabled: canEdit },
    { id: 'edit', label: 'Edit Album…', enabled: canEdit },
    { id: 'album', label: 'Import album', enabled: true },
    { id: 'file', label: 'Import single', enabled: true }
  ]
}
/** A failed permission check leaves the edit entries off but the menu usable. */
export async function cassetteClick(canEditPlayingAlbum: () => Promise<boolean>, openMenu: (canEdit: boolean) => void): Promise<void> {
  let canEdit = false
  try { canEdit = await canEditPlayingAlbum() } catch { /* IPC failures still allow importing. */ }
  openMenu(canEdit)
}

export interface RetroApi {
  mixtapeEditRows(id: string, edit: MixtapeRowEdit): Promise<void>
  mixtapeMissingPaths(id: string): Promise<string[]>
  pickLyricsFile(): Promise<string | null>
  saveLyrics(text: string): Promise<void>
  saveJFlapAccent(save: FlapAccentSave): Promise<void>
  saveJFlapTheme(save: FlapThemeSave): Promise<void>
  saveLyricsTheme(save: LyricsThemeSave): Promise<void>
  editJFlapImage(scope: FlapImageScope): Promise<FlapImagePick | null>
  pickJFlapImage(scope: FlapImageScope): Promise<FlapImageChoice | null>
  decodeJFlapImage(reply: FlapImageDecode): Promise<FlapImagePick>
  saveJFlapImage(save: FlapImageSave): Promise<void>
  revealJFlap(reveal: boolean, revision: number): void
  jFlapMotion(reduced: boolean): void
  saveJFlapText(save: FlapTextSave): Promise<void>
  getJFlap(): Promise<FlapState | null>
  onJFlap(cb: (state: FlapState) => void): () => void
  toggleJFlap(): void
  foldJFlap(): void
  jFlapEntry(kind: FlapEntry | null, revision: number): void
  onJFlapFocus(cb: () => void): () => void
  send(cmd: Command): void
  onEvent(cb: (e: EngineEvent) => void): () => void   // returns unsubscribe
  openFileDialog(): Promise<string | null>
  onOpenRequest(cb: (kind: 'file' | 'album') => void): () => void
  openFolderDialog(): Promise<string | null>
  pathForFile(file: File): string                       // webUtils.getPathForFile
  minimizeWindow(): void                                // acts on the window that calls it
  closeWindow(): void                                   // acts on the window that calls it; closing the playlist window hides it
  showPlaylist(): void
  quit(): void                                          // quits the whole app (the session is saved on quit)
  toggleShade(): void  // satellite windows: roll up to the top bar / restore
  onShaded(cb: (shaded: boolean) => void): () => void
  getRack(): Promise<RackState>
  getMixtapes(): Promise<{ id: string; name: string }[]>
  mixtapeAddTrack(path: string, id: string | null): Promise<void>
  getLocked(): Promise<boolean>
  onLocked(cb: (locked: boolean) => void): () => void
  onRack(cb: (s: RackState) => void): () => void
  rackPlay(dir: string, index?: number): void
  rackAdd(dirs: string[]): void
  onRackNotice(cb: (msg: string) => void): () => void  // rack window: one-line result of a rackAdd import
  rackReorder(dirs: string[]): void
  rackMenu(dir: string | null): void
  rackTracks(dir: string): Promise<Album | null>
  getVisualizerMode(): Promise<VisualizerMode>          // saved power-deck visualizer mode
  setVisualizerMode(m: VisualizerMode): void
  doubleClickMs(): Promise<number>                      // the OS double-click time, read once at startup
  openAlbumEdit(dir: string): void                      // any app window: opens or retargets the single edit window
  getAlbumEdit(): Promise<AlbumEditState | null>        // edit window only: its current target
  onAlbumEdit(cb: (s: AlbumEditState) => void): () => void // edit window: pushed when retargeted while open
  onAlbumEditCover(cb: (u: { dir: string; cover: string | null }) => void): () => void // edit window: the saved cover changed elsewhere (data URL)
  pickAlbumCover(): Promise<{ token: string; dataUrl: string } | null> // edit window only: main's image dialog; dataUrl is a preview
  saveAlbumEdit(save: AlbumEditSave): Promise<void>     // edit window only: rejects on invalid input
  closeAlbumEdit(): void                                // edit window only: closes it, discarding a pending cover
  setAlbumCover(): Promise<{ ok: boolean }>             // app windows: main's image dialog, saved at once as the playing album's cover; ok false when cancelled, busy or no target
  clearAlbumCover(): Promise<{ ok: boolean }>           // app windows: clears the playing album's saved cover
  editPlayingAlbum(section?: EditSection): Promise<boolean>
  canEditPlayingAlbum(): Promise<boolean>
  getLyricsSize(): Promise<number>
  setLyricsSize(step: number): void
  getFlapTextSize(): Promise<number>
  setFlapTextSize(step: number): void
  moveJFlapPage(args: { dir: string; revision: number; index: number; delta: -1 | 1 }): Promise<void>
  getSoundSettings(): Promise<SoundSettings>
  setSoundSettings(s: SoundSettings): void              // main validates (volume clamped to 0..1) and ignores invalid input
  onSoundSettings(cb: (s: SoundSettings) => void): () => void // pushed to every window when the settings change
  openDonate(): void                                    // About window: opens or focuses the Donate window
}
export const IPC = { openRequest: 'dialog:openRequest', mixtapeList: 'mixtape:list', mixtapeAddTrack: 'mixtape:addTrack', jFlapSaveAccent: 'jflap:saveAccent', jFlapSaveTheme: 'jflap:saveTheme', lyricsSaveTheme: 'lyrics:saveTheme', jFlapEditImage: 'jflap:editImage', jFlapPickImage: 'jflap:pickImage', jFlapDecodeImage: 'jflap:decodeImage', jFlapSaveImage: 'jflap:saveImage', jFlapReveal: 'jflap:reveal', jFlapMotion: 'jflap:motion', jFlapSaveText: 'jflap:saveText', jFlapGet: 'jflap:get', jFlapChanged: 'jflap:changed', jFlapToggle: 'jflap:toggle', jFlapFold: 'jflap:fold', jFlapEntry: 'jflap:entry', jFlapFocus: 'jflap:focus', command: 'engine:command', event: 'engine:event', openDialog: 'dialog:open', openFolderDialog: 'dialog:openFolder', minimize: 'window:minimize', close: 'window:close', showPlaylist: 'window:showPlaylist', toggleShade: 'window:toggleShade', shaded: 'window:shaded', windowLocked: 'window:locked', getLocked: 'window:getLocked', quit: 'app:quit', rackGet: 'rack:get', rackChanged: 'rack:changed', rackPlay: 'rack:play', rackAdd: 'rack:add', rackNotice: 'rack:notice', rackReorder: 'rack:reorder', rackMenu: 'rack:menu', rackTracks: 'rack:tracks', getVisualizerMode: 'ui:getVisualizerMode', setVisualizerMode: 'ui:setVisualizerMode', doubleClickMs: 'os:doubleClickMs', openAlbumEdit: 'edit:open', getAlbumEdit: 'edit:get', albumEditChanged: 'edit:changed', pickAlbumCover: 'edit:pickCover', saveAlbumEdit: 'edit:save', closeAlbumEdit: 'edit:close', albumEditCover: 'edit:cover', setAlbumCover: 'album:setCover', editPlayingAlbum: 'album:editPlaying', canEditPlayingAlbum: 'album:canEditPlaying', getFlapTextSize: 'jflap:getTextSize', setFlapTextSize: 'jflap:setTextSize', getLyricsSize: 'lyrics:getSize', setLyricsSize: 'lyrics:setSize', moveJFlapPage: 'jflap:movePage', getSound: 'sound:get', setSound: 'sound:set', soundChanged: 'sound:changed', openDonate: 'info:openDonate' } as const
