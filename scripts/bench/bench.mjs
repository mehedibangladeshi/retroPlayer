// Linux resource benchmark: drives the built app over CDP (renderers) and the Node inspector (main process) through 5 scenarios.
// usage (after `pnpm build` and `cargo build --release --manifest-path engine/Cargo.toml`):
//   node scripts/bench/bench.mjs <appDir> <abs throwaway profile dir> <audio file or folder> [--seconds N] [--out file.json] [--ozone-platform=x11]
// PLAYS AUDIO OUT LOUD. Per scenario: phase A (no probe) samples /proc CPU and RSS; phase B injects a rAF counter for 10 s.
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { aggregate, classify, cpuPct, parseStat, parseVmRssKB, summariseFrames } from './metrics.mjs'

const USAGE = 'usage: node scripts/bench/bench.mjs <appDir> <abs throwaway profile dir> <audio file or folder> [--seconds N] [--out file.json] [--ozone-platform=x11]'
const argv = process.argv.slice(2)
if (argv.includes('--help')) {
  console.log(USAGE)
  process.exit(0)
}
if (process.platform !== 'linux') {
  console.error('bench.mjs is Linux only (it reads /proc)')
  process.exit(1)
}
const flag = (name, dflt) => {
  const i = argv.indexOf(name)
  return i < 0 ? dflt : argv.splice(i, 2)[1]
}
const seconds = Number(flag('--seconds', 30))
const outFile = flag('--out')
const extra = argv.filter((a) => a.startsWith('--ozone'))
const [appDir, ud, audio] = argv.filter((a) => !a.startsWith('--'))
if (!appDir || !ud || !audio) {
  console.error(USAGE)
  process.exit(1)
}
const repo = join(dirname(fileURLToPath(import.meta.url)), '../..')
const sidecar = join(repo, 'engine/target/release/engine-sidecar')
if (!existsSync(sidecar)) {
  console.error('run cargo build --release --manifest-path engine/Cargo.toml')
  process.exit(1)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CLK = Number(execFileSync('getconf', ['CLK_TCK']).toString()) || 100
const SETTLE_MS = 3000
const FRAME_MS = 10000
const INSPECT = 9341
const CDP = 9340

const electron = execFileSync('node', ['-e', "console.log(require('electron'))"], { cwd: appDir }).toString().trim().split(/\r?\n/).pop()
const child = spawn(electron, ['.', `--inspect=${INSPECT}`, `--remote-debugging-port=${CDP}`, `--user-data-dir=${ud}`, ...extra], {
  cwd: appDir,
  env: { ...process.env, RETRO_SIDECAR: sidecar },
  stdio: 'ignore'
})
let burners = []
const cleanup = () => {
  for (const w of burners) void w.terminate()
  child.kill()
}
process.on('exit', cleanup)
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130))

/** One CDP/inspector websocket: evaluate(expr) -> value (rejects on a thrown expression). */
async function connect(url) {
  const ws = new WebSocket(url)
  await new Promise((r) => ws.addEventListener('open', r))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data)
    pending.get(d.id)?.(d)
  })
  const evaluate = (expression) =>
    new Promise((resolve, reject) => {
      const i = ++id
      pending.set(i, (d) => (d.result?.exceptionDetails ? reject(new Error(d.result.exceptionDetails.exception?.description)) : resolve(d.result?.result?.value)))
      ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    })
  return { evaluate, close: () => ws.close() }
}
const json = (port, path) => fetch(`http://127.0.0.1:${port}${path}`).then((r) => r.json())
const pollJson = async (port, path, tries = 100) => {
  for (let i = 0; i < tries; i++) {
    const v = await json(port, path).catch(() => null)
    if (v) return v
    await sleep(200)
  }
  throw new Error(`no answer on :${port}${path}`)
}

/** Main-process eval with the windows table, as scripts/e2e/dock.mjs does. */
const [insp] = await pollJson(INSPECT, '/json/list')
const main = await connect(insp.webSocketDebuggerUrl)
const ev = (expr) =>
  main.evaluate(`(async () => { const { BrowserWindow } = process.mainModule.require('electron');
    const all = BrowserWindow.getAllWindows();
    const byId = (k) => all.find((w) => k === 'player' ? !/#(playlist|album|rack|power)/.test(w.webContents.getURL()) : w.webContents.getURL().endsWith('#' + k));
    ${expr} })()`)
const SIDE = ['playlist', 'album', 'rack', 'power']

for (let i = 0; i < 200 && (await ev(`return all.filter((w) => w.isVisible()).length`).catch(() => 0)) < 1; i++) await sleep(200)
// A fresh profile opens all side windows; wait for them so S3 can rely on them existing.
for (let i = 0; i < 100 && !(await ev(`return ${JSON.stringify(SIDE)}.every((k) => byId(k))`).catch(() => false)); i++) await sleep(200)

const pageUrl = (p) => p.url.split('#')[1] ?? 'player'
const pages = async () => (await json(CDP, '/json/list')).filter((p) => p.type === 'page')
const playerPage = (await pages()).find((p) => pageUrl(p) === 'player')
const player = await connect(playerPage.webSocketDebuggerUrl)
for (let i = 0; i < 100 && !(await player.evaluate(`!!window.retro`)); i++) await sleep(100)
// Latest position.underruns (null while the engine does not report it); read per scenario as end minus start.
await player.evaluate(`window.__benchU = null; window.retro.onEvent((e) => { if (e.type === 'position' && typeof e.underruns === 'number') window.__benchU = e.underruns })`)
const send = (cmd) => player.evaluate(`window.retro.send(${JSON.stringify({ v: 1, ...cmd })})`)

/** Every descendant pid of the electron process (including it) -> { type, ticks, rssKB }. */
function sample() {
  const parent = new Map()
  const stats = new Map()
  for (const d of readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
    try {
      const s = parseStat(readFileSync(`/proc/${d}/stat`, 'utf8'))
      parent.set(Number(d), s.ppid)
      stats.set(Number(d), s)
    } catch {} // exited meanwhile
  }
  const ours = new Set([child.pid])
  for (let grew = true; grew; ) {
    grew = false
    for (const [pid, ppid] of parent) if (!ours.has(pid) && ours.has(ppid)) ours.add(pid), (grew = true)
  }
  const out = new Map()
  for (const pid of ours) {
    try {
      out.set(pid, {
        type: classify(readFileSync(`/proc/${pid}/cmdline`, 'utf8')),
        ticks: stats.get(pid).ticks,
        rssKB: parseVmRssKB(readFileSync(`/proc/${pid}/status`, 'utf8'))
      })
    } catch {}
  }
  return out
}

async function frames() {
  const visible = await ev(`return all.filter((w) => w.isVisible() || w.isMinimized()).map((w) => w.webContents.getURL())`)
  const targets = (await pages()).filter((p) => visible.includes(p.url))
  const conns = await Promise.all(targets.map(async (p) => ({ name: pageUrl(p), c: await connect(p.webSocketDebuggerUrl) })))
  const inject = `(() => { window.__bf = []; window.__bl = undefined; const f = (t) => { if (window.__bl !== undefined) window.__bf.push(t - window.__bl); window.__bl = t; window.__bi = requestAnimationFrame(f) }; window.__bi = requestAnimationFrame(f) })()`
  await Promise.all(conns.map(({ c }) => c.evaluate(inject)))
  await sleep(FRAME_MS)
  const out = {}
  for (const { name, c } of conns) {
    out[name] = summariseFrames(await c.evaluate(`(() => { cancelAnimationFrame(window.__bi); const d = window.__bf; delete window.__bf; delete window.__bl; delete window.__bi; return d })()`))
    c.close()
  }
  return out
}

async function run(name, setup) {
  await setup()
  await sleep(SETTLE_MS)
  const u0 = await player.evaluate(`window.__benchU`)
  const a = sample()
  const t0 = Date.now()
  await sleep(seconds * 1000)
  const b = sample()
  const dt = (Date.now() - t0) / 1000
  const cpu = [...b].map(([pid, s]) => ({ type: s.type, value: cpuPct(s.ticks - (a.get(pid)?.ticks ?? 0), CLK, dt) }))
  const rss = [...b.values()].map((s) => ({ type: s.type, value: s.rssKB / 1024 }))
  const fr = await frames()
  const u1 = await player.evaluate(`window.__benchU`)
  return { scenario: name, cpuPct: aggregate(cpu), rssMB: aggregate(rss), frames: fr, underruns: u0 === null || u1 === null ? null : u1 - u0 }
}

const showSide = (keys) => ev(`for (const k of ${JSON.stringify(SIDE)}) { const w = byId(k); if (!w) continue; if (${JSON.stringify(keys)}.includes(k)) { if (w.isMinimized()) w.restore(); w.show() } else w.hide() }`)
const play = async () => {
  if (statSync(audio).isDirectory()) {
    await send({ type: 'loadAlbum', path: audio })
    await sleep(1000)
    await send({ type: 'playIndex', index: 0 })
  } else {
    await send({ type: 'load', path: audio })
    await sleep(500)
    await send({ type: 'play' })
  }
}
const burn = () => {
  burners = cpus().map(() => new Worker('while (true) {}', { eval: true }))
}
const unburn = async () => {
  await Promise.all(burners.map((w) => w.terminate()))
  burners = []
}

const results = []
try {
  results.push(await run('idle-player', () => showSide([])))
  results.push(await run('play-player', play))
  results.push(await run('play-all', () => showSide(SIDE)))
  results.push(await run('play-power-minimized', () => ev(`byId('power').minimize()`)))
  results.push(
    await run('play-all-contention', async () => {
      await showSide(SIDE)
      burn()
    })
  )
  await unburn()
} finally {
  await unburn()
}

const pad = (v, n = 8) => String(typeof v === 'number' ? v.toFixed(1) : v).padEnd(n)
console.log(['scenario'.padEnd(22), 'cpu%', 'main', 'rend', 'gpu', 'util', 'side', '| rssMB', 'total', '| underruns | fps per window'].map((s, i) => (i ? s.padEnd(8) : s)).join(''))
for (const r of results) {
  const c = r.cpuPct
  console.log(
    r.scenario.padEnd(22) + [c.total, c.main, c.renderer, c.gpu, c.utility, c.sidecar].map((v) => pad(v)).join('') + '| ' + pad(r.rssMB.total) + '| ' + pad(r.underruns ?? 'n/a', 10) + '| ' +
      Object.entries(r.frames).map(([k, f]) => `${k}:${f.fps.toFixed(0)}fps/${f.longFrames}long`).join(' ')
  )
}
if (outFile) writeFileSync(outFile, JSON.stringify(results, null, 2))
process.exit(0)
