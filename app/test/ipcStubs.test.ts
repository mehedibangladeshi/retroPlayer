import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { IPC } from '../src/shared/api.ts'

// Contract coverage for wave-two IPC names, bridge signatures and main wiring.
const src = (rel: string): string => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8')

test('the four wave-two calls are named in the shared IPC table', () => {
  const names = IPC as Record<string, string>
  for (const key of ['editPlayingAlbum', 'getLyricsSize', 'setLyricsSize', 'moveJFlapPage', 'getFlapTextSize', 'setFlapTextSize']) assert.ok(names[key], key)
})

test('the four wave-two calls are declared on RetroApi with their signatures', () => {
  const api = src('shared/api.ts')
  assert.match(api, /editPlayingAlbum\(section\?: EditSection\): Promise<boolean>/)
  assert.match(api, /getLyricsSize\(\): Promise<number>/)
  assert.match(api, /setLyricsSize\(step: number\): void/)
  assert.match(api, /moveJFlapPage\(args: \{ dir: string; revision: number; index: number; delta: -1 \| 1 \}\): Promise<void>/)
})

test('the preload bridge exposes the four wave-two calls', () => {
  const pre = src('preload/index.ts')
  assert.match(pre, /editPlayingAlbum: \(section\) => ipcRenderer\.invoke\(IPC\.editPlayingAlbum, section\)/)
  assert.match(pre, /getLyricsSize: \(\) => ipcRenderer\.invoke\(IPC\.getLyricsSize\)/)
  assert.match(pre, /setLyricsSize: \(step\) => ipcRenderer\.send\(IPC\.setLyricsSize, step\)/)
  assert.match(pre, /moveJFlapPage: \(args\) => ipcRenderer\.invoke\(IPC\.moveJFlapPage, args\)/)
})

test('main wires the wave-two handlers to validated operations', () => {
  const main = src('main/index.ts')
  assert.match(main, /editPlayingAlbum\(fromAppWindow\(e\),/)
  assert.match(main, /parseLyricsSize\(loadSettings\(\)\.lyricsSize\)/)
  assert.match(main, /saveSettings\(\{ lyricsSize: parseLyricsSize\(step\) \}\)/)
  assert.match(main, /saveSettings\(\{ flapTextSize: parseFlapTextSize\(step\) \}\)/)
  assert.match(src('main/settings.ts'), /parseFlapTextSize\(r\.flapTextSize\)/)
  assert.match(main, /parseFlapMove\(arg, state, isFrom\(jflap\.win, e\)\)/)
  assert.match(main, /moveFlapPage\(rackFile, state, true, request\.index, request\.delta\)/)
})

test('every window has an edit menu and player Open actions reach the renderer bridge', () => {
  const main = src('main/index.ts')
  assert.match(main, /editWin = w\s+installEditMenu\(w\)/)
  assert.match(main, /s\.win = w\s+installEditMenu\(w\)/)
  assert.match(main, /const edit = editMenu\(params, w.webContents\)/)
  assert.match(main, /openFile: \(\) => w\.webContents\.send\(IPC\.openRequest, 'file'\)/)
  assert.match(main, /openAlbum: \(\) => w\.webContents\.send\(IPC\.openRequest, 'album'\)/)
  assert.ok(IPC.openRequest)
  assert.match(src('preload/index.ts'), /ipcRenderer\.on\(IPC\.openRequest, listener\)/)
  assert.match(src('preload/index.ts'), /ipcRenderer\.removeListener\(IPC\.openRequest, listener\)/)
  assert.match(src('renderer/src/views/CassettePlayer.tsx'), /window\.retro\.onOpenRequest/)
})

test('J-Flap image picks restore and remember the image directory', () => {
  const main = src('main/index.ts')
  assert.match(main, /albumDir: flap\.state\(\)\.dir, lastOpenDir: lastOpenDir\(\), lastImageDir: loadSettings\(\)\.lastImageDir/)
  assert.match(main, /saveSettings\(\{ lastImageDir: dirname\(file\) \}\)/)
})
