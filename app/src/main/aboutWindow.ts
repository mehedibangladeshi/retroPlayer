import { join } from 'node:path'
import { BrowserWindow, screen } from 'electron'
import { infoBounds, type InfoKind } from '@shared/about'

// About, Donate and Settings are dialogs like Album Edit (docs/WINDOWS.md): frameless, fixed size, parented to the
// player, never satellites (no docking, lock, saved bounds or engine events). One instance per kind.
const TITLES: Record<InfoKind, string> = { about: 'About', donate: 'Donate', settings: 'Settings' }

const open = new Map<InfoKind, BrowserWindow>()

export const infoWindows = (): BrowserWindow[] => [...open.values()].filter((w) => !w.isDestroyed())

/** Opens the window, or focuses it when it is already open. */
export function openInfoWindow(kind: InfoKind, parent: BrowserWindow, devUrl: string | undefined): void {
  const existing = open.get(kind)
  if (existing && !existing.isDestroyed()) {
    existing.focus()
    return
  }
  const pb = parent.getBounds()
  const w = new BrowserWindow({
    ...infoBounds(kind, pb, screen.getDisplayMatching(pb).workArea),
    useContentSize: true,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    parent,
    title: `Cassette Player: ${TITLES[kind]}`,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: { preload: join(__dirname, '../preload/index.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  open.set(kind, w)
  w.once('ready-to-show', () => w.show())
  w.on('maximize', () => w.unmaximize()) // Linux ignores maximizable:false
  w.on('system-context-menu', (e) => e.preventDefault())
  w.on('closed', () => { if (open.get(kind) === w) open.delete(kind) })
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e, url) => {
    if (!devUrl || !url.startsWith(devUrl)) e.preventDefault()
  })
  if (devUrl) void w.loadURL(`${devUrl}#${kind}`)
  else void w.loadFile(join(__dirname, '../renderer/index.html'), { hash: kind })
}
