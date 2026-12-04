import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { imagePickOptions, pickerDir } from '../src/main/pickerDir.ts'

test('picker starts in the existing album directory before the last-open folder', () => {
  assert.equal(pickerDir({ albumDir: '/albums/current', lastOpenDir: '/last', exists: () => true }), '/albums/current')
})

test('picker falls back to the last-open folder without an album or when its directory is missing', () => {
  for (const albumDir of [undefined, null, '/missing']) {
    assert.equal(pickerDir({ albumDir, lastOpenDir: '/last', exists: dir => dir === '/last' }), '/last')
  }
})

test('picker leaves the OS default when neither candidate exists or is supplied', () => {
  assert.equal(pickerDir({ albumDir: '/missing-album', lastOpenDir: '/missing-last', exists: () => false }), undefined)
  assert.equal(pickerDir({ albumDir: null, lastOpenDir: undefined, exists: () => { throw Error('No path to check') } }), undefined)
})

test('image dialog options include the preferred directory, fallbacks and supported image filter', () => {
  for (const [albumDir, lastOpenDir, defaultPath] of [
    ['/album', '/last', '/album'], ['/missing', '/last', '/last'],
    [null, '/missing', undefined], [null, undefined, undefined]
  ] as const) {
    assert.deepEqual(imagePickOptions({ albumDir, lastOpenDir, exists: dir => dir === '/album' || dir === '/last' }), {
      defaultPath,
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
    })
  }
})


test('J-Flap image picker uses its source album target rather than the playing Mixtape id', () => {
  const main = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8')
  const handler = main.slice(main.indexOf('ipcMain.handle(IPC.jFlapPickImage'), main.indexOf('ipcMain.handle(IPC.jFlapDecodeImage'))
  assert.match(handler, /imagePickOptions\(\{ albumDir: flap.state\(\).dir,/)
})
