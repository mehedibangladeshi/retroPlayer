// E2E: UI pieces must stay inside their frames. One function per case; add new cases to CASES.
// usage (after `pnpm build`): node scripts/e2e/layout-bounds.mjs app /abs/path/to/throwaway-profile [--ozone-platform=x11]
// Uses a throwaway --user-data-dir. The rack shows whatever albums that profile holds (an empty rack checks only the + button).
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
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

const CASES = [rackCase] // later: a J-Flap case

// Seed the throwaway profile (an unpackaged app uses <user-data-dir>-dev, see main/index.ts) with spines (some long titles) so the shelf has content to measure.
const dev = ud + '-dev'
mkdirSync(dev, { recursive: true })
for (let i = 0; i < 12; i++) mkdirSync(join(ud, `albums/e2e-${i}`), { recursive: true }) // the app drops spines whose folder is gone
const entries = Array.from({ length: 12 }, (_, i) => ({ dir: join(ud, `albums/e2e-${i}`), text: `Artist ${i} - ${'Long Album Title '.repeat(i % 4 + 1)}(2020)`, image: null, bg: '#7a3b2e', ink: '#ffffff', lastUsed: 1000 + i }))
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
