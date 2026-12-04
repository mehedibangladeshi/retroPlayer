import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { IPC } from '../src/shared/api.ts'

// Task 2.0: stub IPC calls that later tasks wire up. Each must exist in the shared table, the preload bridge, the typed API and main.
const src = (rel: string): string => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8')

test('the four stub calls are named in the shared IPC table', () => {
  const names = IPC as Record<string, string>
  for (const key of ['editPlayingAlbum', 'getLyricsSize', 'setLyricsSize', 'moveJFlapPage']) assert.ok(names[key], key)
})

test('the four stub calls are declared on RetroApi with their signatures', () => {
  const api = src('shared/api.ts')
  assert.match(api, /editPlayingAlbum\(\): Promise<boolean>/)
  assert.match(api, /getLyricsSize\(\): Promise<number>/)
  assert.match(api, /setLyricsSize\(step: number\): void/)
  assert.match(api, /moveJFlapPage\(args: \{ dir: string; revision: number; index: number; delta: -1 \| 1 \}\): Promise<void>/)
})

test('the preload bridge exposes the four stub calls', () => {
  const pre = src('preload/index.ts')
  assert.match(pre, /editPlayingAlbum: \(\) => ipcRenderer\.invoke\(IPC\.editPlayingAlbum\)/)
  assert.match(pre, /getLyricsSize: \(\) => ipcRenderer\.invoke\(IPC\.getLyricsSize\)/)
  assert.match(pre, /setLyricsSize: \(step\) => ipcRenderer\.send\(IPC\.setLyricsSize, step\)/)
  assert.match(pre, /moveJFlapPage: \(args\) => ipcRenderer\.invoke\(IPC\.moveJFlapPage, args\)/)
})

test('main registers a safe handler for each stub call', () => {
  const main = src('main/index.ts')
  assert.match(main, /ipcMain\.handle\(IPC\.editPlayingAlbum, \(\) => false\)/)
  assert.match(main, /ipcMain\.handle\(IPC\.getLyricsSize, \(\) => 0\)/)
  assert.match(main, /ipcMain\.on\(IPC\.setLyricsSize, \(\) => undefined\)/)
  assert.match(main, /ipcMain\.handle\(IPC\.moveJFlapPage, \(\) => undefined\)/)
})
