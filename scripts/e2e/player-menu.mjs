// E2E for the cassette click menu and Reset player. Drives the built app over the Chrome DevTools Protocol.
// usage (after `pnpm build`; needs an audio device to load a track):
//   node scripts/e2e/player-menu.mjs app /abs/path/to/throwaway-profile [--ozone-platform=x11]
// The native right-click menu cannot be clicked from CDP, so Reset runs through the renderer's `unload` command,
// which main routes to the same resetPlayerAction as the menu item.
import { spawn, execFileSync } from 'node:child_process'
import { withX11Flag } from './ozone.mjs'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [appDir, ud, ...extraArgs] = process.argv.slice(2)
const extra = withX11Flag(extraArgs, process.env, process.platform)
const electron = execFileSync('node', ['-e', "console.log(require('electron'))"], { cwd: appDir }).toString().trim().split(/\r?\n/).pop()
const PORT = 9341
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (name, ok, info) => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || info === undefined ? '' : ' ' + JSON.stringify(info)}`)
}
const settingsFile = join(`${ud}-dev`, 'settings.json')
const savedSession = () => { try { return JSON.parse(readFileSync(settingsFile, 'utf8')).session } catch { return undefined } }

function wav(file, seconds, freq, rate = 22050) {
  const n = seconds * rate
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(600 * Math.sin((2 * Math.PI * freq * i) / rate)), 44 + i * 2)
  writeFileSync(file, b)
}
const album = mkdtempSync(join(tmpdir(), 'retro-menu-'))
for (const [i, f] of [220, 330].entries()) wav(join(album, `0${i + 1} Track ${i + 1}.wav`), 30, f)

async function launch() {
  const child = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir=${ud}`, ...extra], { cwd: appDir, env: process.env, stdio: 'ignore' })
  let page
  for (let i = 0; i < 150 && !page; i++) {
    await sleep(200)
    const pages = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => [])
    page = pages.find((p) => p.type === 'page' && !p.url.includes('#'))
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d.result?.result?.value) })
  const player = (expr) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } })) })
  for (let i = 0; i < 50 && !(await player(`!!document.querySelector('.cp-title')`)); i++) await sleep(100)
  const quit = async () => {
    void player(`window.retro.closeWindow()`)
    for (let i = 0; i < 100 && (await fetch(`http://127.0.0.1:${PORT}/json/version`).then(() => true, () => false)); i++) await sleep(100)
    child.kill()
  }
  return { player, quit }
}
const ui = (p) => p.player(`({ title: document.querySelector('.cp-title').textContent, time: document.querySelector('.cp-time')?.textContent ?? null, empty: document.querySelector('.cp-title').classList.contains('empty'), playDisabled: document.querySelector('.cp-btn[aria-label=play]').disabled, error: document.querySelector('.cp-toast')?.textContent ?? null })`)
const menu = (p) => p.player(`[...document.querySelectorAll('.cp-menu [role=menuitem]')].map((b) => [b.textContent, !b.disabled])`)

try {
  let app = await launch()
  // Empty player: menu opens, edit entries disabled.
  await app.player(`document.querySelector('.cp-open').click()`)
  await sleep(400)
  check('empty player menu: 4 entries, edit ones disabled', JSON.stringify(await menu(app)) === JSON.stringify([['Change Cassette face…', false], ['Edit Album…', false], ['Import album', true], ['Import single', true]]), await menu(app))
  await app.player(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`)
  await sleep(200)
  check('Escape closes the menu', (await menu(app)).length === 0)

  await app.player(`window.retro.send({ v: 1, type: 'loadAlbum', path: ${JSON.stringify(album)} })`)
  await sleep(1500)
  let u = await ui(app)
  if (u.error) throw new Error(`engine error (no audio device?): ${u.error}`)
  check('album loaded', !u.empty && !!u.time, u)
  await app.player(`document.querySelector('.cp-open').click()`)
  await sleep(500)
  check('loaded album menu: all four entries enabled', JSON.stringify(await menu(app)) === JSON.stringify([['Change Cassette face…', true], ['Edit Album…', true], ['Import album', true], ['Import single', true]]), await menu(app))
  await app.player(`document.querySelector('.cp-open').click()`)
  await sleep(200)
  check('clicking the cassette again closes the menu', (await menu(app)).length === 0)
  await sleep(1500)
  check('session saved while loaded', !!savedSession(), savedSession())

  // Reset.
  await app.player(`window.retro.send({ v: 1, type: 'unload' })`)
  await sleep(1000)
  u = await ui(app)
  check('player is empty after reset (prompt title, no time, Play disabled)', u.empty && u.time === null && u.playDisabled, u)
  check('rack shows nothing playing', (await app.player('window.retro.getRack()')).nowPlaying == null)
  check('saved session cleared', savedSession() === undefined, savedSession())
  await app.quit()

  app = await launch()
  await sleep(1500)
  u = await ui(app)
  check('relaunch does not restore the cleared album', u.empty && u.time === null, u)
  await app.quit()
} catch (e) {
  failures++
  console.log('FAIL', e.message)
}
process.exit(failures ? 1 : 0)
