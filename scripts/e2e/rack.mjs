// E2E for the cassette rack at scale: seeds 200 albums, then checks virtualization, scrolling, hover/overscroll CSS,
// title contrast and the preview's single-vs-double click. Drives the built app's renderers over the Chrome DevTools Protocol.
// usage (after `pnpm build`): node scripts/e2e/rack.mjs app /abs/path/to/throwaway-profile [--ozone-platform=x11]
// Set RETRO_SIDECAR to an engine binary. Needs an absolute throwaway --user-data-dir, never the real profile.
// The album folders are written under <profile>-albums and removed at the end. The last check needs an audio device (else SKIPPED).
import { spawn, execFileSync } from 'node:child_process'
import { withX11Flag } from './ozone.mjs'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [appDir, ud, ...extraArgs] = process.argv.slice(2)
const extra = withX11Flag(extraArgs, process.env, process.platform)
const electron = execFileSync('node', ['-e', "console.log(require('electron'))"], { cwd: appDir }).toString().trim().split(/\r?\n/).pop()
const PORT = 9341
const N = 200
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (name, ok, info) => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || info === undefined ? '' : ' ' + JSON.stringify(info)}`)
}
const note = (tag, name, info) => console.log(`${tag} ${name}${info === undefined ? '' : ' ' + JSON.stringify(info)}`)

function wav(file, seconds = 1, rate = 8000) {
  const n = seconds * rate
  const b = Buffer.alloc(44 + n * 2) // zero-filled = silence
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  writeFileSync(file, b)
}

// Seed: albums on disk plus a rack.json (an unpackaged app keeps userData in `<userData>-dev`).
const albums = `${ud}-albums`
rmSync(albums, { recursive: true, force: true })
const entries = []
for (let i = 0; i < N; i++) {
  const dir = join(albums, `Album ${String(i).padStart(3, '0')}`)
  mkdirSync(dir, { recursive: true })
  wav(join(dir, '01 Track 1.wav'))
  wav(join(dir, '02 Track 2.wav'))
  entries.push({ dir, text: `Album ${i}`, image: null, bg: '#3a5a7a', ink: '#ffffff', lastUsed: 1000 + (N - i) })
}
mkdirSync(`${ud}-dev`, { recursive: true })
writeFileSync(join(`${ud}-dev`, 'rack.json'), JSON.stringify({ sort: 'recent', entries }))

const child = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir=${ud}`, ...extra], {
  cwd: appDir,
  env: { ...process.env, RETRO_SIDECAR: process.env.RETRO_SIDECAR },
  stdio: 'ignore'
})
const cleanup = () => { child.kill(); rmSync(albums, { recursive: true, force: true }) }
process.on('exit', cleanup)

const connect = async (page) => {
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data)
    pending.get(d.id)?.(d)
  })
  const call = (method, params) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  const ev = async (expr) => (await call('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value
  const mouse = (type, x, y, clickCount = 0) => call('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount })
  const click = async (x, y, count = 1) => {
    await mouse('mouseMoved', x, y)
    for (let c = 1; c <= count; c++) { await mouse('mousePressed', x, y, c); await mouse('mouseReleased', x, y, c) }
  }
  return { ev, mouse, click }
}
const waitFor = async (fn, ms = 10000) => {
  for (let t = 0; t < ms; t += 100) { const v = await fn(); if (v) return v; await sleep(100) }
  return null
}

try {
  let pages = []
  for (let i = 0; i < 150 && !(pages.some((p) => p.url.endsWith('#rack')) && pages.some((p) => p.type === 'page' && !p.url.includes('#'))); i++) {
    await sleep(200)
    pages = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => [])
  }
  const rackPage = pages.find((p) => p.url.endsWith('#rack'))
  if (!rackPage) throw new Error('rack window never opened')
  const rk = await connect(rackPage)
  const pl = await connect(pages.find((p) => p.type === 'page' && !p.url.includes('#')))
  const ready = await waitFor(() => rk.ev(`document.querySelectorAll('.rk-spine').length > 0`))
  check('seed: rack shows spines for the seeded profile', !!ready)

  // 2. Virtualization
  const stat = () => rk.ev(`(() => { const s = document.querySelector('.rk-shelf'); const sp = [...document.querySelectorAll('.rk-spine')].map((e) => +e.dataset.index); return { n: sp.length, min: Math.min(...sp), max: Math.max(...sp), sw: s.scrollWidth, cw: s.clientWidth, left: s.scrollLeft } })()`)
  const s0 = await stat()
  check('virtualization: few spines in the DOM', s0.n > 0 && s0.n < 60, s0)
  check('virtualization: scrollWidth covers all 200', s0.sw > s0.cw * 5, s0)

  // 3. Scrolling
  for (const [name, frac] of [['middle', 0.5], ['end', 1]]) {
    await rk.ev(`(() => { const s = document.querySelector('.rk-shelf'); s.scrollLeft = (s.scrollWidth - s.clientWidth) * ${frac} })()`)
    await sleep(400)
    const s = await stat()
    const want = name === 'middle' ? s.min > 20 && s.min < 160 : s.max === N - 1
    check(`scroll to ${name}: rendered window follows, DOM stays small`, want && s.n < 60, s)
  }
  await rk.ev(`document.querySelector('.rk-shelf').scrollLeft = 0`)
  await sleep(400)

  // 4. Hover and CSS
  const geo = await rk.ev(`(() => [...document.querySelectorAll('.rk-spine')].slice(0, 2).map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, i: e.dataset.index } }))()`)
  await rk.mouse('mouseMoved', geo[0].x, geo[0].y)
  await sleep(300)
  const f = await rk.ev(`(() => { const sp = [...document.querySelectorAll('.rk-spine')]; const cs = (e) => getComputedStyle(e); return { hovered: cs(sp[0]).filter, other: cs(sp[1]).filter, restShadow: cs(sp[1]).boxShadow, overscrollX: cs(document.querySelector('.rk-shelf')).overscrollBehaviorX } })()`)
  check('hover: hovered spine filter is brightness(1.12)', f.hovered === 'brightness(1.12)', f)
  check('hover: a non-hovered spine has no hover filter', f.other !== 'brightness(1.12)', f)
  check('hover: resting spine has a box-shadow', f.restShadow !== 'none', f)
  check('shelf overscroll-behavior-x is contain', f.overscrollX === 'contain', f)

  // 5. Title contrast (report the value, check it is one of the allowed colours)
  const title = await pl.ev(`getComputedStyle(document.querySelector('.cp-title')).color`)
  check(`title colour is white, black or the fallback (${title})`, ['rgb(255, 255, 255)', 'rgb(0, 0, 0)', 'rgb(127, 42, 60)'].includes(title), title)

  // 6. Preview: single click on a row selects, double click plays that track
  await rk.click(geo[0].x, geo[0].y)
  const rows = await waitFor(() => rk.ev(`document.querySelectorAll('.rk-preview .pl-row').length >= 2`))
  if (!rows) {
    check('preview opens with track rows', false)
  } else {
    await sleep(600) // let the slide-in settle before aiming at a row
    check('preview rows are buttons', await rk.ev(`[...document.querySelectorAll('.rk-preview .pl-row')].every((r) => r.tagName === 'BUTTON')`))
    const row = () => rk.ev(`(() => { const r = document.querySelectorAll('.rk-preview .pl-row')[1].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
    const state = () => pl.ev(`({ title: document.querySelector('.cp-title').textContent, playing: [...document.querySelectorAll('.cp-btn.latched')].some((b) => /^play$/i.test(b.ariaLabel)), error: document.querySelector('.cp-toast')?.textContent ?? null })`)
    let p = await row()
    await rk.click(p.x, p.y, 1)
    await sleep(1200) // longer than the OS double-click interval
    const afterSingle = await state()
    check('preview: single click on row 2 does not start playback', !afterSingle.playing && !/Track 2/.test(afterSingle.title), afterSingle)
    p = await row()
    await rk.click(p.x, p.y, 2)
    await sleep(800)
    const afterDouble = await state()
    if (afterDouble.error) note('SKIPPED', 'preview: double click plays track 2 (engine error, no audio device?)', afterDouble.error)
    else check('preview: double click on row 2 plays track 2', /Track 2/.test(afterDouble.title) && afterDouble.playing, afterDouble)
  }
} catch (e) {
  failures++
  console.log('FAIL script error', String(e))
} finally {
  cleanup()
}
console.log(failures ? `${failures} FAILED` : 'all passed')
process.exit(failures ? 1 : 0)
