import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { IPC, MIXTAPE_EDIT_IPC, type AlbumEditState, type RetroApi } from '@shared/api'
import type { Album, EngineEvent } from '@shared/protocol'
import type { RackState } from '@shared/rack'
import { LYRICS_IPC } from '@shared/lyricsFile'
import type { SoundSettings } from '@shared/soundSettings'

const api: RetroApi = {
  mixtapeEditRows: (id, edit) => ipcRenderer.invoke(MIXTAPE_EDIT_IPC.mixtapeEditRows, id, edit),
  mixtapeMissingPaths: (id) => ipcRenderer.invoke(MIXTAPE_EDIT_IPC.mixtapeMissingPaths, id),
  pickLyricsFile: () => ipcRenderer.invoke(LYRICS_IPC.pick),
  saveLyrics: (text) => ipcRenderer.invoke(LYRICS_IPC.save, text),
  saveJFlapAccent: (save) => ipcRenderer.invoke(IPC.jFlapSaveAccent, save),
  saveJFlapTheme: (save) => ipcRenderer.invoke(IPC.jFlapSaveTheme, save),
  saveLyricsTheme: (save) => ipcRenderer.invoke(IPC.lyricsSaveTheme, save),
  editJFlapImage: (scope) => ipcRenderer.invoke(IPC.jFlapEditImage, scope),
  pickJFlapImage: (scope) => ipcRenderer.invoke(IPC.jFlapPickImage, scope),
  decodeJFlapImage: (reply) => ipcRenderer.invoke(IPC.jFlapDecodeImage, reply),
  saveJFlapImage: (save) => ipcRenderer.invoke(IPC.jFlapSaveImage, save),
  revealJFlap: (reveal, revision) => ipcRenderer.send(IPC.jFlapReveal, reveal, revision),
  jFlapMotion: (reduced) => ipcRenderer.send(IPC.jFlapMotion, reduced),
  saveJFlapText: (save) => ipcRenderer.invoke(IPC.jFlapSaveText, save),
  getJFlap: () => ipcRenderer.invoke(IPC.jFlapGet),
  toggleJFlap: () => ipcRenderer.send(IPC.jFlapToggle),
  foldJFlap: () => ipcRenderer.send(IPC.jFlapFold),
  jFlapEntry: (kind, revision) => ipcRenderer.send(IPC.jFlapEntry, kind, revision),
  onJFlap: (cb) => {
    const listener = (_e: IpcRendererEvent, state: Parameters<typeof cb>[0]): void => cb(state)
    ipcRenderer.on(IPC.jFlapChanged, listener)
    return () => { ipcRenderer.removeListener(IPC.jFlapChanged, listener) }
  },
  onJFlapFocus: (cb) => {
    const listener = (): void => cb()
    ipcRenderer.on(IPC.jFlapFocus, listener)
    return () => { ipcRenderer.removeListener(IPC.jFlapFocus, listener) }
  },
  send: (cmd) => ipcRenderer.send(IPC.command, cmd),
  onEvent: (cb) => {
    const listener = (_e: IpcRendererEvent, evt: EngineEvent): void => cb(evt)
    ipcRenderer.on(IPC.event, listener)
    return () => {
      ipcRenderer.removeListener(IPC.event, listener)
    }
  },
  openFileDialog: () => ipcRenderer.invoke(IPC.openDialog) as Promise<string | null>,
  onOpenRequest: (cb) => {
    const listener = (_e: IpcRendererEvent, kind: unknown): void => {
      if (kind === 'file' || kind === 'album') cb(kind)
    }
    ipcRenderer.on(IPC.openRequest, listener)
    return () => { ipcRenderer.removeListener(IPC.openRequest, listener) }
  },
  openFolderDialog: () => ipcRenderer.invoke(IPC.openFolderDialog) as Promise<string | null>,
  pathForFile: (file) => webUtils.getPathForFile(file),
  minimizeWindow: () => ipcRenderer.send(IPC.minimize),
  closeWindow: () => ipcRenderer.send(IPC.close),
  quit: () => ipcRenderer.send(IPC.quit),
  showPlaylist: () => ipcRenderer.send(IPC.showPlaylist),
  toggleShade: () => ipcRenderer.send(IPC.toggleShade),
  onShaded: (cb) => {
    const listener = (_e: IpcRendererEvent, shaded: boolean): void => cb(shaded)
    ipcRenderer.on(IPC.shaded, listener)
    return () => {
      ipcRenderer.removeListener(IPC.shaded, listener)
    }
  },
  getVisualizerMode: () => ipcRenderer.invoke(IPC.getVisualizerMode) as Promise<'bars' | 'wave'>,
  setVisualizerMode: (m) => ipcRenderer.send(IPC.setVisualizerMode, m),
  getLocked: () => ipcRenderer.invoke(IPC.getLocked) as Promise<boolean>,
  onLocked: (cb) => {
    const listener = (_e: IpcRendererEvent, locked: boolean): void => cb(locked)
    ipcRenderer.on(IPC.windowLocked, listener)
    return () => {
      ipcRenderer.removeListener(IPC.windowLocked, listener)
    }
  },
  getRack: () => ipcRenderer.invoke(IPC.rackGet) as Promise<RackState>,
  getMixtapes: () => ipcRenderer.invoke(IPC.mixtapeList),
  mixtapeAddTrack: (path, id) => ipcRenderer.invoke(IPC.mixtapeAddTrack, path, id),
  doubleClickMs: () => ipcRenderer.invoke(IPC.doubleClickMs) as Promise<number>,
  onRack: (cb) => {
    const listener = (_e: IpcRendererEvent, s: RackState): void => cb(s)
    ipcRenderer.on(IPC.rackChanged, listener)
    return () => {
      ipcRenderer.removeListener(IPC.rackChanged, listener)
    }
  },
  rackPlay: (dir, index) => ipcRenderer.send(IPC.rackPlay, dir, index),
  rackAdd: (dirs) => ipcRenderer.send(IPC.rackAdd, dirs),
  onRackNotice: (cb) => {
    const listener = (_e: IpcRendererEvent, msg: string): void => cb(msg)
    ipcRenderer.on(IPC.rackNotice, listener)
    return () => {
      ipcRenderer.removeListener(IPC.rackNotice, listener)
    }
  },
  rackReorder: (dirs) => ipcRenderer.send(IPC.rackReorder, dirs),
  rackMenu: (dir) => ipcRenderer.send(IPC.rackMenu, dir),
  rackTracks: (dir) => ipcRenderer.invoke(IPC.rackTracks, dir) as Promise<Album | null>,
  openAlbumEdit: (dir) => ipcRenderer.send(IPC.openAlbumEdit, dir),
  getAlbumEdit: () => ipcRenderer.invoke(IPC.getAlbumEdit) as Promise<AlbumEditState | null>,
  onAlbumEdit: (cb) => {
    const listener = (_e: IpcRendererEvent, s: AlbumEditState): void => cb(s)
    ipcRenderer.on(IPC.albumEditChanged, listener)
    return () => {
      ipcRenderer.removeListener(IPC.albumEditChanged, listener)
    }
  },
  onAlbumEditCover: (cb) => {
    const listener = (_e: IpcRendererEvent, u: { dir: string; cover: string | null }): void => cb(u)
    ipcRenderer.on(IPC.albumEditCover, listener)
    return () => {
      ipcRenderer.removeListener(IPC.albumEditCover, listener)
    }
  },
  pickAlbumCover: () => ipcRenderer.invoke(IPC.pickAlbumCover) as Promise<{ token: string; dataUrl: string } | null>,
  saveAlbumEdit: (save) => ipcRenderer.invoke(IPC.saveAlbumEdit, save) as Promise<void>,
  closeAlbumEdit: () => ipcRenderer.send(IPC.closeAlbumEdit),
  setAlbumCover: () => ipcRenderer.invoke(IPC.setAlbumCover) as Promise<{ ok: boolean }>,
  clearAlbumCover: () => ipcRenderer.invoke(IPC.setAlbumCover, true) as Promise<{ ok: boolean }>,
  editPlayingAlbum: (section) => ipcRenderer.invoke(IPC.editPlayingAlbum, section) as Promise<boolean>,
  canEditPlayingAlbum: () => ipcRenderer.invoke(IPC.canEditPlayingAlbum) as Promise<boolean>,
  getLyricsSize: () => ipcRenderer.invoke(IPC.getLyricsSize) as Promise<number>,
  setLyricsSize: (step) => ipcRenderer.send(IPC.setLyricsSize, step),
  getFlapTextSize: () => ipcRenderer.invoke(IPC.getFlapTextSize) as Promise<number>,
  setFlapTextSize: (step) => ipcRenderer.send(IPC.setFlapTextSize, step),
  moveJFlapPage: (args) => ipcRenderer.invoke(IPC.moveJFlapPage, args) as Promise<void>,
  getSoundSettings: () => ipcRenderer.invoke(IPC.getSound) as Promise<SoundSettings>,
  setSoundSettings: (s) => ipcRenderer.send(IPC.setSound, s),
  onSoundSettings: (cb) => {
    const listener = (_e: IpcRendererEvent, s: SoundSettings): void => cb(s)
    ipcRenderer.on(IPC.soundChanged, listener)
    return () => { ipcRenderer.removeListener(IPC.soundChanged, listener) }
  },
  openDonate: () => ipcRenderer.send(IPC.openDonate)
}

contextBridge.exposeInMainWorld('retro', api)
