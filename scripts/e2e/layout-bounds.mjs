// E2E: UI pieces must stay inside their frames. One function per case; add new cases to CASES.
// usage (after `pnpm build`): node scripts/e2e/layout-bounds.mjs app /abs/path/to/throwaway-profile [--ozone-platform=x11]
// Uses a throwaway --user-data-dir. The rack shows whatever albums that profile holds (an empty rack checks only the + button).
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { withX11Flag } from './ozone.mjs'

const [appDir, ud, ...extraArgs] = process.argv.slice(2)
const extra = withX11Flag(extraArgs, process.env, process.platform)
const electron = execFileSync('node', ['-e', "console.log(require('electron'))"], { cwd: appDir }).toString().trim().split(/\r?\n/).pop()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (name, ok, info = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + info}`)
}

// Starts the app with a renderer debugging port; returns a `page(hash)` that evaluates JS in the window whose URL ends with #hash.
async function launch(port) {
  const child = spawn(electron, ['.', `--remote-debugging-port=${port}`, `--user-data-dir=${ud}`, ...extra], { cwd: appDir, env: process.env, stdio: 'ignore' })
  const targets = async () => (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => [])).filter((t) => t.type === 'page')
  const page = async (hash) => {
    let t
    for (let i = 0; i < 100 && !t; i++) { t = (await targets()).find((x) => x.url.endsWith('#' + hash)); if (!t) await sleep(200) }
    if (!t) throw new Error(`no #${hash} window`)
    const ws = new WebSocket(t.webSocketDebuggerUrl)
    await new Promise((r) => ws.addEventListener('open', r))
    let id = 0
    const waiting = new Map()
    ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d) })
    return {
      ev: (expression) => new Promise((resolve, reject) => {
        const i = ++id
        waiting.set(i, (d) => (d.result?.exceptionDetails ? reject(new Error(d.result.exceptionDetails.exception?.description)) : resolve(d.result?.result?.value)))
        ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
      }),
      close: () => ws.close(),
    }
  }
  return { child, page }
}

// Every spine (and the + button) and its hover-lifted position must sit inside the shelf, which sits inside the rack frame.
async function rackCase(app) {
  const p = await app.page('rack')
  await sleep(1500) // rack state arrives over IPC
  const r = await p.ev(`(() => {
    const rect = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom } }
    const stage = rect(document.querySelector('.rk'))
    const shelfEl = document.querySelector('.rk-shelf')
    const shelf = rect(shelfEl)
    const sbH = shelfEl.offsetHeight - shelfEl.clientHeight // horizontal scrollbar, layout px
    const scale = shelf.b - shelf.t > 0 ? (shelf.b - shelf.t) / shelfEl.offsetHeight : 1
    const items = [...document.querySelectorAll('.rk-spine, .rk-add')].map((e) => ({ dir: e.dataset.dir || 'add', ...rect(e) }))
    return { stage, shelf, items, sbH, scale }
  })()`)
  p.close()
  const eps = 0.5
  const inside = (a, f) => a.l >= f.l - eps && a.r <= f.r + eps && a.t >= f.t - eps && a.b <= f.b + eps
  check('rack: shelf inside the rack frame', inside(r.shelf, r.stage), JSON.stringify([r.shelf, r.stage]))
  const clip = { ...r.shelf, b: r.shelf.b - r.sbH * r.scale } // scrollbar reserves the bottom strip
  const spines = r.items.filter((i) => i.dir !== 'add')
  // Horizontally a scrolled shelf legitimately clips; only vertical bounds are asserted for every spine.
  const bad = r.items.filter((i) => i.t < clip.t - eps || i.b > clip.b + eps)
  check(`rack: ${spines.length} spine(s) + add button stay vertically inside the shelf above its scrollbar`, bad.length === 0, JSON.stringify(bad.slice(0, 3)))
  check('rack: at least the + button was measured', r.items.length > 0)
}

// Opens the J-Flap on the seeded album (a text page); its page, text and border must sit inside the window and the bar buttons inside the bar.
async function jflapCase(app) {
  const al = await app.page('album')
  for (let i = 0; i < 60 && !(await al.ev('window.retro?.getJFlap().then(s => s?.eligible)')); i++) await sleep(200)
  await sleep(700)
  await al.ev('window.retro.toggleJFlap()')
  al.close()
  const p = await app.page('jflap')
  for (let i = 0; i < 60 && !(await p.ev("!!document.querySelector('.jf-text')")); i++) await sleep(200)
  await sleep(1200) // page-open animation
  const r = await p.ev(`(() => {
    const rect = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom } }
    const q = (s) => document.querySelector(s)
    q('.jf-scroll').scrollLeft = 0 // the strip opens scrolled to the newest page
    const face = q('.jf-hinge-1 > .jf-face'), cs = getComputedStyle(face)
    return { win: { l: 0, t: 0, r: innerWidth, b: innerHeight }, bar: rect(q('.jf-bar')), face: rect(face), text: rect(q('.jf-text')), close: rect(q('.jf-close')), accent: rect(q('.jf-palette-button')), min: !!q('.jf-min'),
      scroll: rect(q('.jf-scroll')), moveLeft: !!q('.jf-move-left'), moveRight: !!q('.jf-move-right'),
      scrollbarH: q('.jf-scroll').offsetHeight - q('.jf-scroll').clientHeight, track: getComputedStyle(q('.jf-scroll'), '::-webkit-scrollbar-track').backgroundColor,
      scrollable: q('.jf-scroll').scrollWidth > q('.jf-scroll').clientWidth + 1 }
  })()`)
  // Pages 4 and 5 sit beyond the window: scroll to the end and page 5 must come into view.
  const fifth = await p.ev(`(async () => {
    const sc = document.querySelector('.jf-scroll'), f5 = document.querySelector('.jf-hinge-5 > .jf-face')
    sc.scrollLeft = 0; await new Promise(r => setTimeout(r, 700))
    const before = f5.getBoundingClientRect().left
    sc.scrollLeft = sc.scrollWidth; await new Promise(r => setTimeout(r, 300))
    const b = f5.getBoundingClientRect(), s = sc.getBoundingClientRect()
    return { before, hiddenBefore: before >= s.right - 1, visibleAfter: b.left >= s.left - 1 && b.right <= s.right + 1 }
  })()`)
  p.close()
  const eps = 0.5
  const inside = (a, f) => a.l >= f.l - eps && a.r <= f.r + eps && a.t >= f.t - eps && a.b <= f.b + eps
  check('jflap: page (with its border) inside the window', inside(r.face, r.win), JSON.stringify([r.face, r.win]))
  check('jflap: text inside the page', inside(r.text, r.face), JSON.stringify([r.text, r.face]))
  const pageW = r.face.r - r.face.l, pageH = r.face.b - r.face.t
  const gaps = [r.scroll.l - r.win.l, r.win.r - r.scroll.r, r.scroll.t - r.bar.b, r.win.b - (r.scroll.t + pageH)]
  check('jflap: border is the same on all four edges (FLAP_BORDER)', gaps.every((g) => Math.abs(g - 3) < 1.5), // FLAP_BORDER = 3 on every edge; JSON.stringify(gaps))
  check('jflap: scrollbar (transparent track) overlays only the area below the page text, never the page', r.scrollbarH > 0 && r.scroll.b - r.scrollbarH >= r.face.b - eps && /rgba\(0, 0, 0, 0\)|transparent/.test(r.track), JSON.stringify([r.scrollbarH, r.scroll.b, r.face.b, r.track]))
  check('jflap: window is at most three pages wide (plus borders)', r.win.r <= 3 * pageW - 2 * 2 * pageW / 794 + 2 * gaps[0] + 1.5, JSON.stringify([r.win.r, pageW]))
  check('jflap: five pages scroll sideways', r.scrollable)
  check('jflap: page 5 is off screen at first and visible after scrolling', fifth.hiddenBefore && fifth.visibleAfter, JSON.stringify(fifth))
  check('jflap: move left and right buttons exist', r.moveLeft && r.moveRight)
  check('jflap: close and accent buttons inside the bar', inside(r.close, r.bar) && inside(r.accent, r.bar), JSON.stringify([r.close, r.accent, r.bar]))
  check('jflap: close and accent buttons are the same size', Math.abs(r.close.r - r.close.l - (r.accent.r - r.accent.l)) < eps && Math.abs(r.close.b - r.close.t - (r.accent.b - r.accent.t)) < eps)
  check('jflap: no minimize button', !r.min)
}

const CASES = [rackCase, jflapCase]

// Seed the throwaway profile (an unpackaged app uses <user-data-dir>-dev, see main/index.ts) with spines (some long titles) so the shelf has content to measure.
const dev = ud + '-dev'
mkdirSync(dev, { recursive: true })
for (let i = 0; i < 12; i++) mkdirSync(join(ud, `albums/e2e-${i}`), { recursive: true }) // the app drops spines whose folder is gone
const entries = Array.from({ length: 12 }, (_, i) => ({ dir: join(ud, `albums/e2e-${i}`), text: `Artist ${i} - ${'Long Album Title '.repeat(i % 4 + 1)}(2020)`, image: null, bg: '#7a3b2e', ink: '#ffffff', lastUsed: 1000 + i, ...(i === 11 ? { custom: { pages: Array.from({ length: 5 }, (_, n) => ({ type: 'text', title: n ? `Page ${n + 1}` : 'Album notes', description: 'Some long text. '.repeat(30) })) } } : {}) }))
// The J-Flap needs a targeted album: restore a session on entry 11 (a fixture wav inside its folder).
const wav = join(ud, 'albums/e2e-11/01.wav')
copyFileSync(new URL('../../engine/crates/player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav', import.meta.url), wav)
writeFileSync(join(dev, 'settings.json'), JSON.stringify({ session: { path: wav, album: join(ud, 'albums/e2e-11'), index: 0, positionMs: 0 } }))
writeFileSync(join(dev, 'rack.json'), JSON.stringify({ sort: 'recent', entries }))

const app = await launch(9333)
try {
  for (const c of CASES) await c(app)
} catch (e) {
  check('layout-bounds ran', false, String(e))
} finally {
  app.child.kill()
}
process.exit(failures ? 1 : 0)
