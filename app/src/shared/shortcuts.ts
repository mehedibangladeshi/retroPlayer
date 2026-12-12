// Match the context menu and the window-specific key handlers. Shared keys
// list both actions so the Settings reference shows each key once.
export const SHORTCUTS = [
  { key: 'Space', actions: ['Play / Pause'] },
  { key: 'Left', actions: ['Previous / Restart (hold: rewind)'] },
  { key: 'Right', actions: ['Next Track (hold: fast-forward)'] },
  { key: 'N', actions: ['Next Track'] },
  { key: 'P', actions: ['Previous Track'] },
  { key: 'Up', actions: ['Volume Up', 'Playlist: Select Previous'] },
  { key: 'Down', actions: ['Volume Down', 'Playlist: Select Next'] },
  { key: 'L', actions: ['Loop Song'] },
  { key: 'S', actions: ['Stop'] },
  { key: 'Shift+S', actions: ['Shuffle'] },
  { key: 'V', actions: ['Visualizer: Bars / Wave (power deck)'] },
  { key: 'CmdOrCtrl+O', actions: ['Open File…'] },
  { key: 'CmdOrCtrl+Shift+O', actions: ['Open Album…'] },
  { key: 'CmdOrCtrl+L', actions: ['Show Playlist'] },
  { key: 'Enter', actions: ['Playlist: Play Selected'] }
] as const
