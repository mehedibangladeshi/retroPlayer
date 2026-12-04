// After pnpm build: node scripts/e2e/albumlock.mjs (Linux X11/XWayland).
// CDP inspects hit targets; XTest supplies native clicks/drags, since DOM.click
// and CDP Input bypass Electron's native draggable-region hit testing.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs'
import { waitStable } from './settle.mjs'

const repo = process.cwd(), root = mkdtempSync('/tmp/albumlock-'), ud = root + '/profile', dir = root + '/Album'
mkdirSync(dir)
copyFileSync(repo + '/engine/crates/player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav', dir + '/01.wav')
mkdirSync(ud + '-dev')
writeFileSync(ud + '-dev/rack.json', JSON.stringify({ sort: 'recent', entries: [{ dir, text: 'Album', image: null, bg: '#333333', ink: '#ffffff', lastUsed: 1 }] }))
writeFileSync(ud + '-dev/settings.json', JSON.stringify({ session: { path: dir + '/01.wav', album: dir, index: 0, positionMs: 0 } }))
const electron = execFileSync('node', ['-e', 'console.log(require("electron"))'], { cwd: repo + '/app' }).toString().trim()
const child = spawn(electron, ['.', '--inspect=9405', '--remote-debugging-port=9404', '--user-data-dir=' + ud, '--ozone-platform=x11'], { cwd: repo + '/app', stdio: ['ignore', 'pipe', 'pipe'] })
let logs = ''
child.stderr.on('data', b => logs += b)
child.stdout.on('data', b => logs += b)
const sockets = [], sleep = ms => new Promise(r => setTimeout(r, ms))
async function wait(fn) {
  for (let i = 0; i < 120; i++) { const v = await fn(); if (v) return v; await sleep(100) }
  throw Error('timeout ' + logs.slice(-1500))
}
async function connect(port, select) {
  const page = await wait(() => fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()).then(select).catch(() => null))
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  sockets.push(ws)
  await new Promise(r => ws.addEventListener('open', r))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', m => { const d = JSON.parse(m.data); pending.get(d.id)?.(d) })
  return async expression => {
    const result = await new Promise((resolve, reject) => {
      const n = ++id, timer = setTimeout(() => { pending.delete(n); reject(Error('CDP timeout')) }, 10000)
      pending.set(n, d => { clearTimeout(timer); pending.delete(n); resolve(d) })
      ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    })
    assert.ok(!result.error && !result.result?.exceptionDetails, JSON.stringify(result))
    return result.result.result.value
  }
}
async function pointer(p, dx = 0, dy = 0) {
  await new Promise((resolve, reject) => {
    const c = spawn('python3', [repo + '/scripts/e2e/drag-linux.py', ...[p.x, p.y, dx, dy, dx || dy ? 15 : 1].map(v => String(Math.round(v)))], { stdio: 'inherit' })
    c.on('error', reject)
    c.on('exit', code => code === 0 ? resolve() : reject(Error('pointer exited ' + code)))
  })
}
try {
  assert.equal(process.platform, 'linux', 'native input harness currently supports Linux')
  const al = await connect(9404, pages => pages.find(p => p.url.endsWith('#album')))
  const main = await connect(9405, pages => pages[0])
  await main(`globalThis.lockElectron = process.mainModule.require('electron'); undefined`)
  const menu = label => main(`(() => {
    const {Menu,BrowserWindow} = lockElectron, original = Menu.prototype.popup;
    let menu;
    Menu.prototype.popup = function () { menu = this };
    try { BrowserWindow.getAllWindows().find(w => !w.webContents.getURL().includes('#')).webContents.emit('context-menu', {}) }
    finally { Menu.prototype.popup = original }
    const item = menu.items.find(i => i.label === 'Windows').submenu.items.find(i => i.label === ${JSON.stringify(label)});
    if (!item || item.enabled === false) throw Error('menu unavailable'); item.click(); return true;
  })()`)
  await wait(() => al('window.retro?.getJFlap().then(s => s?.eligible)'))
  await menu('Lock Windows')
  await wait(() => al("document.querySelector('.al-stage.locked') !== null"))
  const bounds = () => main(`Object.fromEntries(lockElectron.BrowserWindow.getAllWindows().filter(w => w.isVisible()).map(w => [w.webContents.getURL().split('#')[1] || 'player', w.getBounds()]))`)
  async function click(selector) {
    await main(`lockElectron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('#album')).focus()`)
    await sleep(150)
    const p = await al(`(() => {
      const b = document.querySelector(${JSON.stringify(selector)}), r = b.getBoundingClientRect(), x = r.x + r.width/2, y = r.y + r.height/2;
      if (document.elementFromPoint(x,y)?.closest('button') !== b) throw Error('wrong DOM hit target');
      if (getComputedStyle(b).webkitAppRegion !== 'no-drag') throw Error('control is draggable');
      window.albumLockClicks = 0; b.addEventListener('click', () => window.albumLockClicks++, {once:true});
      return {x:screenX+x, y:screenY+y};
    })()`)
    await pointer(p)
    assert.equal(await al('window.albumLockClicks'), 1, selector + ' must receive a native click while locked')
  }
  await click('.al-tab:nth-of-type(3)')
  assert.equal(await al("document.querySelector('.al-lyrics') !== null"), true)
  await click('.al-tab:nth-of-type(1)')
  assert.equal(await al("document.querySelector('.al-lyrics') === null"), true)
  await click('.al-tab:nth-of-type(2)')
  await wait(() => al('window.retro.getJFlap().then(s => s.open)'))
  await click('.al-tab:nth-of-type(2)')
  await wait(() => al('window.retro.getJFlap().then(s => !s.open)'))
  // Target Change explicitly: Clear shares the cover-control class and opens no dialog.
  // Exercise cover edit without opening a native file dialog.
  await main(`globalThis.coverDialogCalls = 0; lockElectron.dialog.showOpenDialog = async () => { coverDialogCalls++; return {canceled:true,filePaths:[]} }; undefined`)
  await click('.al-coveredit[aria-label="Change cover art"]')
  await wait(() => main('coverDialogCalls === 1'))
  await click('.al-chrome')
  await wait(() => al("document.querySelector('.al-body') === null"))
  await click('.al-chrome')
  await wait(() => al("document.querySelector('.al-body') !== null"))
  console.log('PASS locked native clicks: all three tabs, cover edit, roll up and restore')
  await main(`lockElectron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('#album')).focus()`)
  const before = await waitStable(bounds)
  const p = await al(`(() => {const r=document.querySelector('.al-body').getBoundingClientRect();return {x:screenX+r.x+5,y:screenY+r.y+r.height/2}})()`)
  await pointer(p, 25, 20)
  const after = await waitStable(bounds)
  const dx = after.album.x - before.album.x, dy = after.album.y - before.album.y
  assert.ok(Math.abs(dx) > 5 || Math.abs(dy) > 5, 'empty locked body must drag')
  for (const [name, b] of Object.entries(before)) {
    assert.ok(Math.abs(after[name].x - b.x - dx) <= 2 && Math.abs(after[name].y - b.y - dy) <= 2, name + ' must follow the locked body drag')
  }
  console.log('PASS empty body native drag moves the locked window group')
  await click('.al-chrome[aria-label="Close album art"]')
  await wait(() => main(`!lockElectron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('#album')).isVisible()`))
  console.log('PASS locked title-bar close')
} finally {
  for (const ws of sockets) ws.close()
  child.kill()
  await new Promise(resolve => child.exitCode !== null ? resolve() : child.once('exit', resolve))
  rmSync(root, { recursive: true, force: true })
}
