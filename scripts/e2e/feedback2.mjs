// E2E for the feedback-batch-2 behaviours: info windows, sound settings, power deck chrome, J-Flap wheel/fold, rack search.
// usage (after `pnpm build` + sidecar build): node scripts/e2e/feedback2.mjs app /abs/throwaway-profile [--ozone-platform=x11]
// The native context menu is read by intercepting Menu.prototype.popup through the main inspector (as jflap.mjs does).
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { withX11Flag } from './ozone.mjs'

const [appDir, ud, ...extraArgs] = process.argv.slice(2)
const extra = withX11Flag(extraArgs, process.env, process.platform)
const repo = process.cwd()
const electron = execFileSync('node', ['-e', "console.log(require('electron'))"], { cwd: appDir }).toString().trim().split(/\r?\n/).pop()
const PORT = 9361, INSPECT = 9362
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (name, ok, info) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info === undefined ? '' : ' ' + JSON.stringify(info)}`) }
const skip = (name, why) => console.log(`SKIP ${name} ${why}`)
const dev = ud + '-dev'
const RELAUNCH_ONLY = !!process.env.RELAUNCH_ONLY // re-checks persistence on an existing profile
if (!RELAUNCH_ONLY) { rmSync(ud, { recursive: true, force: true }); rmSync(dev, { recursive: true, force: true }) }
mkdirSync(dev, { recursive: true })
const dirs = ['A', 'B', 'C'].map((n) => join(ud, 'albums', 'Album ' + n))
for (const d of RELAUNCH_ONLY ? [] : dirs) { mkdirSync(d, { recursive: true }); copyFileSync(repo + '/engine/crates/player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav', d + '/01.wav') }
const pages = [1, 2, 3, 4].map((i) => ({ type: 'text', title: 'Page ' + i, description: 'x' }))
if (!RELAUNCH_ONLY) writeFileSync(dev + '/rack.json', JSON.stringify({ sort: 'recent', entries: dirs.map((dir, i) => ({ dir, text: 'Artist ' + i + ' - Album ' + 'ABC'[i], image: null, bg: '#7a3b2e', ink: '#ffffff', lastUsed: 10 - i, ...(i === 0 ? { custom: { pages } } : {}) })) }))
if (!RELAUNCH_ONLY) writeFileSync(dev + '/settings.json', JSON.stringify({ session: { path: dirs[0] + '/01.wav', album: dirs[0], index: 0, positionMs: 0 } }))

const sockets = []
let child, logs = ''
const targets = () => fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => [])
async function wait(fn, ms = 15000) { for (let i = 0; i < ms / 100; i++) { const v = await fn(); if (v) return v; await sleep(100) } throw Error('timeout ' + logs.slice(-800)) }
async function connect(t) {
  const ws = new WebSocket(t.webSocketDebuggerUrl); sockets.push(ws)
  await new Promise((r) => ws.addEventListener('open', r))
  let id = 0; const w = new Map()
  ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d) })
  const call = (method, params = {}) => new Promise((res, rej) => { const i = ++id; setTimeout(() => rej(new Error('CDP timeout ' + method)), 8000); w.set(i, (d) => (d.error ? rej(new Error(d.error.message)) : res(d.result))); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (expression) => { const r = await call('Runtime.evaluate', { expression: `(async()=>(${expression}))()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails)); return r.result.value }
  return { call, ev }
}
const byHash = async (h) => connect(await wait(async () => (await targets()).find((t) => t.type === 'page' && t.url.endsWith('#' + h))))
async function launch() {
  child = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, `--inspect=${INSPECT}`, `--user-data-dir=${ud}`, ...extra], { cwd: appDir, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stderr.on('data', (b) => (logs += b)); child.stdout.on('data', (b) => (logs += b))
  const main = await connect(await wait(() => fetch(`http://127.0.0.1:${INSPECT}/json/list`).then((r) => r.json()).then((p) => p[0]).catch(() => null)))
  const player = await connect(await wait(async () => (await targets()).find((t) => t.type === 'page' && !t.url.includes('#'))))
  await wait(() => player.ev("!!document.querySelector('.cp-title')"))
  return { main, player }
}
async function quit(app) {
  void app.player.ev('window.retro.closeWindow()')
  for (const s of sockets.splice(0)) s.close() // an open --inspect socket makes Electron wait for the debugger and never exit
  for (let i = 0; i < 100 && (await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }).then(() => true, () => false)); i++) await sleep(100)
  child.kill()
  await sleep(2000) // let the old process release the debug ports before a relaunch
}
// Opens the player context menu with popup intercepted; returns top-level labels and optionally clicks one (path = [top] or [top, sub]).
const menu = (main, path) => main.ev(`(()=>{const {Menu,BrowserWindow}=process.mainModule.require('electron');const old=Menu.prototype.popup;let m;Menu.prototype.popup=function(){m=this};try{BrowserWindow.getAllWindows().find(w=>!w.webContents.getURL().includes('#')&&!w.getParentWindow()).webContents.emit('context-menu',{})}finally{Menu.prototype.popup=old}
  const path=${JSON.stringify(path ?? [])};let items=m.items;const top=items.map(i=>i.label)
  for(const [n,l] of path.entries()){const it=items.find(i=>i.label===l);if(!it)return {top,missing:l};if(n===path.length-1)it.click();else items=it.submenu.items}
  return {top,windows:m.items.find(i=>i.label==='Windows')?.submenu.items.map(i=>i.label)}})()`)
const mouse = async (page, x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 }); }
const centre = (page, sel) => page.ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}})()`)
const winState = (main, hash) => main.ev(`(()=>{const w=process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('#${hash}'));return w&&!w.isDestroyed()?{visible:w.isVisible(),h:w.getBounds().height,w:w.getBounds().width}:null})()`)

try {
  let app
  if (!RELAUNCH_ONLY) {
  app = await launch()
  const { main, player } = app
  await sleep(1500)

  // (1) menu entries and the windows they open
  const m = await menu(main)
  check('(1) menu has Settings…, About, Donate (bKash)…', ['Settings…', 'About', 'Donate (bKash)…'].every((l) => m.top.includes(l)), m.top)
  for (const [label, hash] of [['Settings…', 'settings'], ['About', 'about'], ['Donate (bKash)…', 'donate']]) {
    await menu(main, [label])
    const t = await wait(async () => (await targets()).find((x) => x.url.endsWith('#' + hash))).catch(() => null)
    check(`(1) ${label} opens #${hash}`, !!t, (await targets()).map((x) => x.url))
  }
  const about = await byHash('about'), donate = await byHash('donate')
  const aboutText = await wait(async () => { const t = await about.ev('document.body.innerText'); return t.includes('joint effort') && t }).catch(() => about.ev('document.body.innerText'))
  check('(1) About text has credit', aboutText.includes('joint effort by Alex and the Monsters and Mehedi Hasan Bangladeshi'), aboutText.slice(0, 200))
  await wait(() => donate.ev("document.querySelector('img.donate-card')?.complete"))
  const dn = await donate.ev(`({ text: document.body.innerText.includes('01677001494'), nw: document.querySelector('img.donate-card')?.naturalWidth })`)
  check('(1) Donate shows 01677001494 and QR image loaded', dn.text && dn.nw > 0, dn)

  // (2) sound settings
  const s = await byHash('settings')
  await s.ev('window.retro.setSoundSettings({enabled:false,volume:0.3})'); await sleep(300)
  check('(2) set/get {enabled:false,volume:0.3}', JSON.stringify(await s.ev('window.retro.getSoundSettings()')) === JSON.stringify({ enabled: false, volume: 0.3 }), await s.ev('window.retro.getSoundSettings()'))
  await s.ev('window.retro.setSoundSettings({enabled:false,volume:5})'); await sleep(300)
  check('(2) volume 5 clamps to 1', (await s.ev('window.retro.getSoundSettings()')).volume === 1, await s.ev('window.retro.getSoundSettings()'))
  await s.ev('window.retro.setSoundSettings({enabled:false,volume:0.3})'); await sleep(200)
  await s.ev(`[window.retro.setSoundSettings('junk'), window.retro.setSoundSettings({enabled:'x',volume:'y'}), window.retro.setSoundSettings(null)]`); await sleep(300)
  const after = await s.ev('window.retro.getSoundSettings()')
  check('(2) garbage ignored', after.enabled === false && after.volume === 0.3, after)
  await sleep(1000)

  // (3) power deck chrome, unlocked then locked
  const powerOpen = async () => { if (!(await winState(main, 'power'))?.visible) await menu(main, ['Windows', 'Power Deck']); await wait(async () => (await winState(main, 'power'))?.visible) }
  const rollUpAndClose = async (tag) => {
    await powerOpen(); await sleep(800)
    const pw = await byHash('power')
    const full = (await winState(main, 'power')).h
    await mouse(pw, ...Object.values(await centre(pw, '.pd-chrome[aria-label="Roll up"]')))
    await sleep(900)
    const rolled = await winState(main, 'power')
    check(`(3) ${tag} minimize rolls up`, rolled.h < full, { full, rolled: rolled.h })
    await mouse(pw, ...Object.values(await centre(pw, '.pd-chrome[aria-label="Restore"]')))
    await sleep(900)
    const back = await winState(main, 'power')
    check(`(3) ${tag} restore unrolls`, back.h === full, { full, back: back.h })
    await mouse(pw, ...Object.values(await centre(pw, '.pd-chrome[aria-label="Close power deck"]')))
    await sleep(900)
    const closed = await winState(main, 'power')
    check(`(3) ${tag} close hides window`, !closed || !closed.visible, closed)
  }
  await rollUpAndClose('unlocked')
  await menu(main, ['Windows', 'Lock Windows']); await sleep(500)
  check('(3) windows locked', await player.ev('window.retro.getLocked()'))
  await rollUpAndClose('locked')
  await menu(main, ['Windows', 'Lock Windows']); await sleep(500)

  // (4) J-Flap wheel and fold/unfold
  const al = await byHash('album')
  await wait(() => al.ev('window.retro.getJFlap().then(s=>s?.eligible)')).catch(() => null)
  const st = await al.ev('window.retro.getJFlap()')
  if (!st?.eligible || st.pages?.length < 4) skip('(4) J-Flap', 'album not eligible or <4 pages: ' + JSON.stringify({ eligible: st?.eligible, pages: st?.pages?.length }))
  else {
    await al.ev('window.retro.toggleJFlap()')
    const jf = await byHash('jflap')
    await wait(() => jf.ev("document.querySelectorAll('.jf-hinge.open').length>=3")); await sleep(1500)
    const full = await winState(main, 'jflap')
    const before = await jf.ev(`document.querySelector('.jf-scroll').scrollLeft`)
    const info = await jf.ev(`(()=>{const e=document.querySelector('.jf-scroll');return {max:e.scrollWidth-e.clientWidth,strip:e.classList.contains('strip')}})()`)
    const c = await centre(jf, '.jf-scroll')
    await jf.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y })
    await jf.call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: c.x, y: c.y, deltaX: 0, deltaY: 300 })
    await sleep(800)
    const afterW = await jf.ev(`document.querySelector('.jf-scroll').scrollLeft`)
    check('(4) vertical wheel scrolls .jf-scroll sideways', afterW > before, { before, afterW, ...info })

    // sampler in main: window width/visibility + .jf-stage class every 50 ms
    await main.ev(`(()=>{const {BrowserWindow}=process.mainModule.require('electron');const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('#jflap'));globalThis.__s=[];globalThis.__t=setInterval(async()=>{try{const cls=w.isDestroyed()?null:await w.webContents.executeJavaScript("document.querySelector('.jf-stage')?.className");globalThis.__s.push({t:Date.now(),w:w.getBounds().width,v:w.isVisible(),cls})}catch{}},50);return 1})()`)
    const mark = () => main.ev('Date.now()')
    const samples = async () => main.ev('globalThis.__s.splice(0)')
    await sleep(200); await samples()
    const t0 = await mark()
    await jf.ev('window.retro.foldJFlap()')
    await sleep(2000)
    const fs = (await samples()).filter((x) => x.t > t0 + 100)
    check('(4) `framed` absent while folding', fs.length > 3 && fs.every((x) => !(x.cls ?? '').includes('framed')), fs.filter((x) => (x.cls ?? '').includes('framed')).slice(0, 3))
    const hid = await winState(main, 'jflap')
    check('(4) window hidden after fold', !hid || !hid.visible, { hid, widths: [...new Set(fs.map((x) => x.w))].slice(0, 12) })
    const t1 = await mark()
    await al.ev('window.retro.toggleJFlap()')
    // reconnect each poll: the flap window is new after a fold
    const cls = async () => (await byHash('jflap').then((c) => c.ev(`document.querySelector('.jf-stage')?.className ?? ''`), () => ''))
    await wait(() => cls().then((c) => c.includes('framed')), 6000).catch(() => {})
    await sleep(500)
    const us = (await samples()).filter((x) => x.t > t1)
    const last = us[us.length - 1]
    check('(4) window full width after unfold, visible', last && last.v && Math.abs(last.w - full.w) <= 2, { last, full: full.w })
    check('(4) framed present again after unfold', (last?.cls ?? '').includes('framed'), last)
    await main.ev('clearInterval(globalThis.__t)')
  }

  // (5) rack search
  await menu(main, ['Windows', 'Cassette Rack']).catch(() => {})
  const rk = await byHash('rack')
  await wait(() => rk.ev("document.querySelectorAll('.rk-spine').length>0"))
  await rk.ev(`document.querySelector('.rk-search button').click()`)
  await wait(() => rk.ev(`!!document.querySelector('.rk-search input')`))
  const ic = await centre(rk, '.rk-search input')
  await mouse(rk, ic.x, ic.y)
  await rk.call('Input.insertText', { text: 'Artist' }); await sleep(500)
  const n0 = await rk.ev(`document.querySelectorAll('.rk-spine').length`)
  const sp = await centre(rk, '.rk-spine')
  await mouse(rk, sp.x, sp.y); await sleep(700)
  const v = await rk.ev(`({ v: document.querySelector('.rk-search input')?.value, n: document.querySelectorAll('.rk-spine').length })`)
  check('(5) search value and spine count unchanged after clicking a spine', v.v === 'Artist' && v.n === n0 && n0 > 0, { n0, ...v })

  await quit(app)
  }

  // (2b) persistence across relaunch
  const saved = JSON.parse(readFileSync(dev + '/settings.json', 'utf8')).sound
  check('(2) settings.json has sound', saved?.enabled === false && saved?.volume === 0.3, saved)
  app = await launch(); await sleep(1500)
  const again = await app.player.ev('window.retro.getSoundSettings()')
  check('(2) sound settings persisted across relaunch', again.enabled === false && again.volume === 0.3, again)
  await quit(app)
} catch (e) {
  failures++
  console.log('FAIL script error', e.message)
} finally {
  for (const ws of sockets) try { ws.close() } catch {}
  child?.kill()
}
process.exit(failures ? 1 : 0)
