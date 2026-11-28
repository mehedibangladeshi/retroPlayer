import { test } from 'node:test'
import assert from 'node:assert/strict'
import { withX11Flag } from '../../scripts/e2e/ozone.mjs'

const wl = { WAYLAND_DISPLAY: 'wayland-0' }

test('withX11Flag: adds the flag on a Wayland Linux session', () => {
  assert.deepEqual(withX11Flag(['--a'], wl, 'linux'), ['--a', '--ozone-platform=x11'])
})
test('withX11Flag: keeps an explicit ozone flag', () => {
  assert.deepEqual(withX11Flag(['--ozone-platform=wayland'], wl, 'linux'), ['--ozone-platform=wayland'])
})
test('withX11Flag: leaves X11 sessions, Windows and macOS alone', () => {
  assert.deepEqual(withX11Flag([], {}, 'linux'), [])
  assert.deepEqual(withX11Flag([], wl, 'win32'), [])
  assert.deepEqual(withX11Flag([], wl, 'darwin'), [])
})
test('withX11Flag: does not mutate its input', () => {
  const extra: string[] = []
  withX11Flag(extra, wl, 'linux')
  assert.deepEqual(extra, [])
})
