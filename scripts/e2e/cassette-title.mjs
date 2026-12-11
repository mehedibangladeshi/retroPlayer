// E2E for the per-design cassette title box. Loads a long-titled file, applies every custom design through the
// album edit window, and checks the title sits inside its box and does not overflow. Saves a screenshot per design.
// usage (after `pnpm build`; needs an audio device):
//   node scripts/e2e/cassette-title.mjs app /abs/throwaway-profile [--shots /abs/dir] [--ozone-platform=x11]
import { spawn, execFileSync } from 'node:child_process'
import { withX11Flag } from './ozone.mjs'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2)
const shotsAt = args.indexOf('--shots')
const shots = shotsAt >= 0 ? args.splice(shotsAt, 2)[1] : null
const [appDir, ud, ...extraArgs] = args
const extra = withX11Flag(extraArgs, process.env, process.platform)
const electron = execFileSync('node', ['-e', "console.log(require('electron'))"], { cwd: appDir }).toString().trim().split(/\r?\n/).pop()
const PORT = 9347
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (name, ok, info) => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || info === undefined ? '' : ' ' + JSON.stringify(info)}`)
}
// Mirrors TITLE_BOXES in app/src/shared/cassettes.ts (design px, 767x616 composition).
const BOXES = {
  'low-fry-cassette': [232, 153, 352, 23], geq: [214, 120, 353, 23], 'red-tape': [286, 128, 208, 45], 'audio-star': [211, 161, 352, 23],
  'audio-master': [221, 127, 352, 23], junkman: [214, 141, 352, 23], 'audio-king': [259, 166, 352, 22], 'red-velvet': [184, 311, 352, 23],
  hero: [149, 306, 273, 32], 'nagasaki-j': [174, 183, 365, 27], hissmate: [226, 131, 348, 23], 'blue-bolt': [202, 133, 352, 23],
  'sound-machine': [169, 188, 285, 23], 'audio-red': [214, 135, 353, 23], 'tape-to-tape': [177, 150, 352, 22], analogic: [206, 148, 338, 15]
}

function wav(file, seconds, freq, rate = 22050) {
  const n = seconds * rate
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(600 * Math.sin((2 * Math.PI * freq * i) / rate)), 44 + i * 2)
  writeFileSync(file, b)
}
const dir = mkdtempSync(join(tmpdir(), 'retro-title-'))
const TITLES = { medium: 'The Quick Brown Fox Jumps Over Lazy Dogs', long: 'An Extremely Long Track Title That Goes On And On Far Beyond Any Sensible Cassette Label Width Whatsoever Really' }
// One single-track album per title: the design belongs to the album, and loading a lone file leaves it.
const albums = {}
for (const [k, t] of Object.entries(TITLES)) {
  albums[k] = join(dir, k)
  mkdirSync(albums[k])
  wav(join(albums[k], `01 ${t}.wav`), 30, k === 'long' ? 220 : 330)
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d.result) })
  const send = (method, params) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  return new Promise((r) => ws.addEventListener('open', () => r({ send, eval: async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value })))
}
const pages = () => fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => [])

const child = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir=${ud}`, ...extra], { cwd: appDir, env: process.env, stdio: 'ignore' })
try {
  let main
  for (let i = 0; i < 150 && !main; i++) {
    await sleep(200)
    main = (await pages()).find((p) => p.type === 'page' && !p.url.includes('#'))
  }
  const player = await connect(main.webSocketDebuggerUrl)
  for (let i = 0; i < 50 && !(await player.eval(`!!document.querySelector('.cp-title')`)); i++) await sleep(100)
  const playAlbum = async (kind) => {
    await player.eval(`window.retro.send({ v: 1, type: 'loadAlbum', path: ${JSON.stringify(albums[kind])} })`)
    for (let i = 0; i < 40 && /click or drop/i.test(await player.eval(`document.querySelector('.cp-title-text, .cp-title').textContent`)); i++) await sleep(150)
    await sleep(300)
    return player.eval(`window.retro.getRack().then((r) => r.nowPlaying)`)
  }
  const first = await playAlbum('medium')
  const title = await player.eval(`document.querySelector('.cp-title').textContent`)
  if (!/quick/i.test(title) || !first) throw new Error(`album not loaded (no audio device?): ${title}`)
  if (shots) mkdirSync(shots, { recursive: true })

  const setDesign = async (albumPath, id) => {
    await player.eval(`window.retro.openAlbumEdit(${JSON.stringify(albumPath)})`)
    let edit
    for (let i = 0; i < 50 && !edit; i++) {
      await sleep(200)
      edit = (await pages()).find((p) => p.type === 'page' && p.url.endsWith('#edit'))
    }
    const ew = await connect(edit.webSocketDebuggerUrl)
    const saved = await ew.eval(`(async () => { const s = await window.retro.getAlbumEdit(); await window.retro.saveAlbumEdit({ dir: s.dir, design: ${JSON.stringify(id)}, custom: {} }); return true })().catch((e) => String(e))`)
    void ew.eval(`window.retro.closeAlbumEdit()`) // the window closes before it can reply
    await sleep(500)
    return saved
  }
  for (const [id, [x, y, w, h]] of Object.entries(BOXES)) {
    for (const kind of Object.keys(TITLES)) {
      const albumPath = await playAlbum(kind)
      const saved = await setDesign(albumPath, id)
      if (saved !== true) { check(`${id} ${kind}: design applied`, false, saved); continue }
      await sleep(300)
      const m = await player.eval(`(() => {
        const el = document.querySelector('.cp-title'), t = el.querySelector('.cp-title-text'), p = el.offsetParent
        const pr = p.getBoundingClientRect(), s = pr.width / p.offsetWidth, r = el.getBoundingClientRect(), tr = t.getBoundingClientRect()
        return { x: (r.left - pr.left) / s, y: (r.top - pr.top) / s, w: r.width / s, h: r.height / s,
          tx: (tr.left - pr.left) / s, ty: (tr.top - pr.top) / s, tw: tr.width / s, th: tr.height / s,
          clippedX: t.scrollWidth > t.clientWidth + 1, clippedY: t.scrollHeight > t.clientHeight + 1, font: getComputedStyle(el).fontSize, text: t.textContent }
      })()`)
      const near = (a, b) => Math.abs(a - b) <= 1
      check(`${id} ${kind}: box at design position`, near(m.x, x) && near(m.y, y) && near(m.w, w) && near(m.h, h), m)
      check(`${id} ${kind}: text inside box`, m.tx >= x - 1 && m.ty >= y - 1 && m.tx + m.tw <= x + w + 1 && m.ty + m.th <= y + h + 1, m)
      const ellipsis = kind === 'long' && m.clippedX
      console.log(`  ${id} ${kind}: font ${m.font}, lines~${Math.round(m.th / (parseFloat(m.font) * 1.2)) || 1}${ellipsis ? ', ellipsis' : ''}`)
      if (shots && kind === 'long') {
        const png = await player.send('Page.captureScreenshot', { format: 'png' })
        writeFileSync(join(shots, `${id}.png`), Buffer.from(png.data, 'base64'))
      }
      if (shots && kind === 'medium') {
        const png = await player.send('Page.captureScreenshot', { format: 'png' })
        writeFileSync(join(shots, `${id}-medium.png`), Buffer.from(png.data, 'base64'))
      }
    }
  }
  void player.eval(`window.retro.closeWindow()`)
  await sleep(1000)
} catch (e) {
  failures++
  console.log('FAIL', e.message)
}
child.kill()
process.exit(failures ? 1 : 0)
