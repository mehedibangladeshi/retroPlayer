// E2E: cassette spines (also hover-lifted, with their shadow) must stay inside the rack shelf at several window sizes.
// usage (after `pnpm build`): node scripts/e2e/rack-overflow.mjs app /abs/path/to/throwaway-profile [--ozone-platform=x11]
// Seeds the throwaway profile with albums, resizes the rack window over CDP (Browser.setWindowBounds) and measures with real hover.
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { withX11Flag } from './ozone.mjs'

const [appDir, ud, ...extraArgs] = process.argv.slice(2)
const extra = withX11Flag(extraArgs, process.env, process.platform)
const electron = execFileSync('node', ['-e', "console.log(require('electron'))"], { cwd: appDir }).toString().trim().split(/\r?\n/).pop()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (name, ok, info = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + info}`) }

const dev = ud + '-dev'
mkdirSync(dev, { recursive: true })
const N = 30
for (let i = 0; i < N; i++) mkdirSync(join(ud, `albums/e2e-${i}`), { recursive: true })
const entries = Array.from({ length: N }, (_, i) => ({ dir: join(ud, `albums/e2e-${i}`), text: `Artist ${i} - ${'Long Album Title '.repeat(i % 4 + 1)}(2020)`, image: null, bg: '#7a3b2e', ink: '#ffffff', lastUsed: 1000 + i }))
writeFileSync(join(dev, 'rack.json'), JSON.stringify({ sort: 'recent', entries }))

const port = 9351
const child = spawn(electron, ['.', `--remote-debugging-port=${port}`, `--user-data-dir=${ud}`, ...extra], { cwd: appDir, env: process.env, stdio: 'ignore' })
const list = async () => (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => [])).filter((t) => t.type === 'page')
async function connect(hash) {
  let t
  for (let i = 0; i < 100 && !t; i++) { t = (await list()).find((x) => x.url.endsWith('#' + hash)); if (!t) await sleep(200) }
  if (!t) throw new Error(`no #${hash} window`)
  const ws = new WebSocket(t.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r))
  let id = 0
  const waiting = new Map()
  ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d) })
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; waiting.set(i, (d) => (d.error ? rej(new Error(d.error.message)) : res(d.result))); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value }
  return { send, ev, targetId: t.id }
}

// Measures the spine at index `at` (hovered with a real mouse move when `hover`) against the shelf's visible area
// (above its horizontal scrollbar) and the whole page. Shadow reach is added: it must also clear the shelf.
const measure = (at, hover) => `(() => {
  const rect = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom } }
  const shelfEl = document.querySelector('.rk-shelf')
  const scale = shelfEl.getBoundingClientRect().height / shelfEl.offsetHeight
  const sb = (shelfEl.offsetHeight - shelfEl.clientHeight) * scale
  const s = rect(shelfEl)
  const el = document.querySelectorAll('.rk-spine')[${at}]
  const sp = rect(el)
  return { win: [innerWidth, innerHeight], shelf: s, sb, spine: sp, scale, sh: getComputedStyle(el).boxShadow }
})()`

try {
  const p = await connect('rack')
  await sleep(1500)
  const sizes = [[1623, 936], [900, 520], [700, 900], [1400, 400], [620, 400], [2000, 1100]]
  for (const [w, h] of sizes) {
    await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }) // Electron has no Browser.setWindowBounds; this resizes the viewport the layout reads
    await sleep(700)
    for (const hover of [false, true]) {
      const sample = await p.ev(`(() => { const e = document.querySelectorAll('.rk-spine')[1]; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
      if (hover) await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sample.x, y: sample.y })
      else await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
      await sleep(400)
      const r = await p.ev(measure(1, hover))
      const eps = 0.5
      const reach = hover ? 8 * r.scale : 5 * r.scale // box-shadow blur+offset below the spine (hover 4px+8px blur ~ 8 visible, rest 2px+5px)
      const top = r.spine.t - r.shelf.t, bottom = r.shelf.b - r.sb - r.spine.b
      check(`${w}x${h} shelfH ${(r.shelf.b - r.shelf.t).toFixed(0)} spineH ${(r.spine.b - r.spine.t).toFixed(0)} ${hover ? "hovered" : "resting"}: spine inside shelf (top gap ${top.toFixed(1)}, bottom gap ${bottom.toFixed(1)}, scale ${r.scale.toFixed(3)})`, top >= -eps && bottom >= -eps, JSON.stringify(r))
      check(`${w}x${h} ${hover ? 'hovered' : 'resting'}: shadow clears the shelf bottom`, bottom >= reach - 1 * r.scale - eps, `bottom gap ${bottom.toFixed(1)} < shadow ${reach.toFixed(1)}`)
      if (!hover) {
        // The shelf box is the panel's outer rim; spines must stop at the inner recess, so the shelf's outer strip (one margin wide)
        // must not hit-test as a spine (clip-path clips hit testing). Probe 3 screen px inside each side edge, at mid height.
        const hit = await p.ev(`(() => { const s = document.querySelector('.rk-shelf').getBoundingClientRect(); const y = (s.top + s.bottom) / 2
          return [s.left + 3, s.right - 3].map((x) => !!document.elementFromPoint(x, y)?.closest('.rk-spine, .rk-add')) })()`)
        await p.ev(`document.querySelector('.rk-shelf').scrollLeft = 1e6`)
        await sleep(300)
        const hitEnd = await p.ev(`(() => { const s = document.querySelector('.rk-shelf').getBoundingClientRect(); const y = (s.top + s.bottom) / 2
          return [s.left + 3, s.right - 3].map((x) => !!document.elementFromPoint(x, y)?.closest('.rk-spine, .rk-add')) })()`)
        await p.ev(`document.querySelector('.rk-shelf').scrollLeft = 0`)
        check(`${w}x${h}: no spine over the panel rim (left/right edge strip, scrolled to start and end)`, !hit[0] && !hit[1] && !hitEnd[0] && !hitEnd[1], JSON.stringify({ start: hit, end: hitEnd }))
      }
      if (w === 1623 && hover) await p.send('Page.captureScreenshot').then((s) => writeFileSync(join(dev, 'rack-hover.png'), Buffer.from(s.data, 'base64'))).catch(() => {})
    }
  }
} catch (e) {
  check('rack-overflow ran', false, String(e))
} finally {
  child.kill()
}
process.exit(failures ? 1 : 0)
