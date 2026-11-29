// Built-app Linux CDP check, isolated profile and generated silent WAV; no audio samples enter JS playback.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'

const repo = resolve(import.meta.dirname, '../..')
const require = createRequire(join(repo, 'app/package.json'))
const root = mkdtempSync(join(tmpdir(), 'lyricsedit-'))
const album = join(root, 'album'), profile = join(root, 'profile')
mkdirSync(album); mkdirSync(profile + '-dev')
const song = join(album, 'Song.wav')
const wave = Buffer.alloc(44 + 44100 * 2)
wave.write('RIFF'); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8)
wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
wave.writeUInt32LE(44100, 24); wave.writeUInt32LE(88200, 28); wave.writeUInt16LE(2, 32)
wave.writeUInt16LE(16, 34); wave.write('data', 36); wave.writeUInt32LE(wave.length - 44, 40)
writeFileSync(song, wave)
writeFileSync(profile + '-dev/settings.json', JSON.stringify({ session: { path: song, album, index: 0, positionMs: 0 }, windowsLocked: true }))
const child = spawn(require('electron'), ['.', '--remote-debugging-port=9424', '--inspect=9425', '--user-data-dir=' + profile, '--ozone-platform=x11'], { cwd: join(repo, 'app'), stdio: ['ignore', 'pipe', 'pipe'] })
let logs = ''; child.stderr.on('data', b => logs += b); child.stdout.on('data', b => logs += b)
const sockets = [], sleep = ms => new Promise(r => setTimeout(r, ms))
async function wait(fn) {
  for (let n = 0; n < 100; n++) { const result = await fn(); if (result) return result; await sleep(100) }
  throw new Error('Timeout: ' + logs.slice(-1800))
}
async function connect(url) {
  const ws = new WebSocket(url); sockets.push(ws)
  await new Promise(r => ws.addEventListener('open', r))
  let id = 0; const pending = new Map()
  ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) } })
  const call = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  const ev = async expression => {
    const d = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (d.error || d.result?.exceptionDetails) throw new Error(JSON.stringify(d))
    return d.result?.result?.value
  }
  return { call, ev }
}
try {
  const pages = () => fetch('http://127.0.0.1:9424/json/list').then(r => r.json()).catch(() => [])
  const al = await connect((await wait(async () => (await pages()).find(p => p.url.endsWith('#album')))).webSocketDebuggerUrl)
  const pl = await connect((await wait(async () => (await pages()).find(p => p.type === 'page' && !p.url.includes('#')))).webSocketDebuggerUrl)
  const lyric = async () => {
    await wait(() => al.ev(`!!document.querySelector('.al-tab')`))
    await al.ev(`[...document.querySelectorAll('.al-tab')].find(b=>b.textContent==='Lyric').click()`)
  }
  await lyric()
  await wait(() => al.ev(`!!document.querySelector('.al-stage.locked')`))
  await wait(() => al.ev(`!![...document.querySelectorAll('button')].find(b=>b.textContent==='Paste lyrics'&&!b.disabled)`))
  await al.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Paste lyrics').click()`)
  const text = 'Hello from a sidecar\n\nবাংলা <b>literal</b>'
  await wait(() => al.ev(`!!document.querySelector('textarea')`))
  await al.call('Input.insertText', { text })
  await wait(() => al.ev(`document.querySelector('textarea').value===${JSON.stringify(text)}`))
  assert.equal(await al.ev(`getComputedStyle(document.querySelector('textarea')).webkitAppRegion`), 'no-drag')
  const editorShot = await al.call('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(root, 'lyrics-editor.png'), Buffer.from(editorShot.result.data, 'base64'))
  chmodSync(album, 0o555)
  try {
    await al.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Save').click()`)
    await wait(() => al.ev(`document.querySelector('#lyrics-error')?.textContent.includes('song folder is read-only')`))
    assert.equal(existsSync(join(album, 'Song.txt')), false)
    assert.equal(await al.ev(`document.querySelector('textarea').value`), text)
  } finally { chmodSync(album, 0o755) }
  await al.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Save').click()`)
  await wait(() => al.ev(`document.querySelector('.al-lyrics-plain')?.textContent===${JSON.stringify(text)}`))
  assert.equal(readFileSync(join(album, 'Song.txt'), 'utf8'), text)
  await al.call('Page.reload'); await lyric()
  await wait(() => al.ev(`document.querySelector('.al-lyrics-plain')?.textContent===${JSON.stringify(text)}`))
  await al.ev(`globalThis.lyricsLoads=[];window.retro.onEvent(e=>{if(e.type==='lyrics')globalThis.lyricsLoads.push(e)});undefined`)
  await pl.ev(`window.retro.send({v:1,type:'load',path:${JSON.stringify(song)}})`)
  await wait(() => al.ev(`globalThis.lyricsLoads.some(e=>e.lyrics.kind==='plain')`))
  await wait(() => al.ev(`document.querySelector('.al-lyrics-plain')?.textContent===${JSON.stringify(text)}`))
  await al.ev(`document.querySelector('[aria-label="Edit lyrics"]').click()`)
  await wait(() => al.ev(`document.querySelector('textarea')?.value===${JSON.stringify(text)}`))
  await al.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Cancel').click()`)
  // Use the real main-process dialog handler with a deterministic dialog result over the inspector.
  const mainTargets = await fetch('http://127.0.0.1:9425/json/list').then(r => r.json())
  const main = await connect(mainTargets[0].webSocketDebuggerUrl)
  const picked = join(root, 'picked.lrc'); writeFileSync(picked, '\uFEFF[00:00.00]Loaded from file')
  await main.ev(`(()=>{const e=process.mainModule.require('electron');globalThis.oldLyricsDialog=e.dialog.showOpenDialog;e.dialog.showOpenDialog=async(_parent,options)=>{globalThis.lyricsPickerOptions=options;return {canceled:false,filePaths:[${JSON.stringify(picked)}]}};return true})()`)
  await al.ev(`document.querySelector('[aria-label="Edit lyrics"]').click()`)
  await al.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Load file').click()`)
  await wait(() => al.ev(`document.querySelector('textarea')?.value==='[00:00.00]Loaded from file'`))
  assert.equal(existsSync(join(album, 'Song.lrc')), false)
  assert.equal(await main.ev('globalThis.lyricsPickerOptions.defaultPath'), album)
  assert.deepEqual(await main.ev('globalThis.lyricsPickerOptions.filters[0].extensions'), ['lrc', 'txt'])
  await al.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Save').click()`)
  await wait(() => al.ev(`document.querySelector('.al-lyric-line')?.textContent==='Loaded from file'`))
  assert.equal(readFileSync(join(album, 'Song.lrc'), 'utf8'), '[00:00.00]Loaded from file')
  await main.ev(`process.mainModule.require('electron').dialog.showOpenDialog=globalThis.oldLyricsDialog;undefined`)
  const shot = await al.call('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(root, 'lyrics-editor-result.png'), Buffer.from(shot.result.data, 'base64'))
  console.log('PASS paste/save, read-only error/retry, disk contents, renderer reload, later load, edit/cancel, locked textarea, picker import/default/filter/BOM, deferred save and timed precedence; artifacts ' + root)
} finally { for (const ws of sockets) ws.close(); child.kill() }
