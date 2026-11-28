// On Wayland the app relaunches itself under XWayland and the spawned process exits at once,
// which breaks the e2e scripts; so they force X11 unless the caller chose a platform.
export function withX11Flag(extra, env, platform) {
  if (platform !== 'linux' || !env.WAYLAND_DISPLAY || extra.some((a) => a.startsWith('--ozone-platform'))) return extra
  return [...extra, '--ozone-platform=x11']
}
