/**
 * Whether a window should receive an engine event. position and levels arrive about
 * 20 Hz each while playing, and a hidden or minimized window cannot show them, so
 * sending them only makes it re-render for nothing. Every other event goes to all windows.
 */
export function wantsEvent(type: string, win: { visible: boolean; minimized: boolean }): boolean {
  if (type !== 'position' && type !== 'levels') return true
  return win.visible && !win.minimized
}
