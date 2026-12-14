import type { MenuItemConstructorOptions } from 'electron'
import { BOOST_STEPS } from '@shared/boost'

// Every keyboard shortcut (renderer: input/useKeyboard.ts, input/powerKeys.ts, views/rowKeys.ts). Keep in step with them.
const SHORTCUTS: ([label: string, key: string] | null)[] = [
  ['Play / Pause', 'Space'],
  ['Previous / Restart (hold: rewind)', 'Left'],
  ['Next Track (hold: fast-forward)', 'Right'],
  ['Next Track', 'N'],
  ['Previous Track', 'P'],
  null,
  ['Volume Up', 'Up'],
  ['Volume Down', 'Down'],
  ['Loop Song', 'L'],
  ['Stop', 'S'],
  ['Shuffle', 'Shift+S'],
  ['Visualizer: Bars / Wave (power deck)', 'V'],
  null,
  ['Open File…', 'CmdOrCtrl+O'],
  ['Open Album…', 'CmdOrCtrl+Shift+O'],
  ['Show Playlist', 'CmdOrCtrl+L'],
  null,
  ['Playlist: Select Previous', 'Up'],
  ['Playlist: Select Next', 'Down'],
  ['Playlist: Play Selected', 'Enter']
]

// The player's right-click menu. `toggle(i, show)` shows or hides windows[i].
export function contextMenu(
  windows: { label: string; visible: boolean }[],
  toggle: (i: number, show: boolean) => void,
  actions: { reset: () => void; fillGaps: () => void; toggleLock?: () => void; openFile?: () => void; openAlbum?: () => void; editAlbum?: () => void; editCassetteFace?: () => void; resetPlayer?: () => void; settings?: () => void; about?: () => void; donate?: () => void }, // editAlbum: only while an album is loaded
  boost: { db: number; set: (db: number) => void },
  locked = false,
  canLock = false
): MenuItemConstructorOptions[] {
  return [
    {
      label: 'Windows',
      submenu: [
        ...windows.map((w, i): MenuItemConstructorOptions => ({ label: w.label, type: 'checkbox', checked: w.visible, click: () => toggle(i, !w.visible) })),
        { type: 'separator' },
        { label: 'Reset Windows', click: actions.reset },
        { label: 'Fill Gaps', click: actions.fillGaps },
        { label: 'Lock Windows', type: 'checkbox', checked: locked, enabled: locked || canLock, click: () => actions.toggleLock?.() }
      ]
    },
    {
      label: 'Volume boost',
      submenu: BOOST_STEPS.map((db): MenuItemConstructorOptions => ({ label: db === 0 ? 'Off' : `+${db} dB`, type: 'radio', checked: db === boost.db, click: () => boost.set(db) }))
    },
    {
      label: 'Keyboard Shortcuts',
      // The keys only show beside each item: the windows handle them, so the menu must not bind them.
      submenu: SHORTCUTS.map((s) => (s ? { label: s[0], accelerator: s[1], registerAccelerator: false } : { type: 'separator' }))
    },
    { label: 'Open file…', enabled: !!actions.openFile, click: () => actions.openFile?.() },
    { label: 'Open album…', enabled: !!actions.openAlbum, click: () => actions.openAlbum?.() },
    { label: 'Edit Album…', enabled: !!actions.editAlbum, click: () => actions.editAlbum?.() },
    { label: 'Change cassette face…', enabled: !!actions.editAlbum, click: () => actions.editCassetteFace?.() },
    { type: 'separator' },
    { label: 'Reset player', enabled: !!actions.resetPlayer, click: () => actions.resetPlayer?.() },
    { type: 'separator' },
    { label: 'Settings…', click: () => actions.settings?.() },
    // shortcut: placeholder that does nothing yet, wire it up when updates exist.
    { label: 'Check for Updates…' },
    { label: 'About', click: () => actions.about?.() },
    { label: 'Donate (bKash)…', click: () => actions.donate?.() }
  ]
}

// Side windows the user closed (by their hash), saved so they stay closed at the next launch.
export function setHidden(list: string[] | undefined, hash: string, hidden: boolean): string[] {
  const rest = (list ?? []).filter((h) => h !== hash)
  return hidden ? [...rest, hash] : rest
}

export function parseHidden(v: unknown): string[] | undefined {
  return Array.isArray(v) ? v.filter((h): h is string => typeof h === 'string' && h !== '') : undefined
}

export function parseLocked(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined
}
