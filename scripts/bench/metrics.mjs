// Pure helpers for scripts/bench/bench.mjs (tested in app/test/benchMetrics.test.ts).
const TYPES = ['main', 'renderer', 'gpu', 'utility', 'sidecar']

/** /proc/<pid>/stat line -> comm, ppid, utime+stime ticks. comm may hold spaces and ')', so split at the last ')'. */
export function parseStat(line) {
  const open = line.indexOf('(')
  const close = line.lastIndexOf(')')
  const f = line.slice(close + 2).split(' ') // f[0] is field 3 (state)
  return { comm: line.slice(open + 1, close), ppid: Number(f[1]), ticks: Number(f[11]) + Number(f[12]) }
}

/** VmRSS in kB from /proc/<pid>/status text (0 when absent, e.g. a kernel thread). */
export const parseVmRssKB = (status) => Number(/^VmRSS:\s+(\d+)/m.exec(status)?.[1] ?? 0)

/** /proc/<pid>/cmdline -> main | renderer | gpu | utility | sidecar. Chromium rewrites its title with spaces, so split on both NUL and space. */
export function classify(cmdline) {
  const args = cmdline.split(/[\0 ]+/).filter(Boolean)
  if (args[0].split('/').pop() === 'engine-sidecar') return 'sidecar'
  const type = args.find((a) => a.startsWith('--type='))?.slice(7)
  return type === undefined ? 'main' : type === 'renderer' ? 'renderer' : type === 'gpu-process' ? 'gpu' : 'utility'
}

/** Percent of one core (100 = one full core). */
export const cpuPct = (deltaTicks, clkTck, seconds) => (seconds > 0 ? (100 * deltaTicks) / (clkTck * seconds) : 0)

/** [{type, value}] -> per-type sums plus total. */
export function aggregate(samples) {
  const out = { ...Object.fromEntries(TYPES.map((t) => [t, 0])), total: 0 }
  for (const { type, value } of samples) {
    out[type] += value
    out.total += value
  }
  return out
}

/** rAF frame deltas (ms) -> fps over the sampled time and the count of frames over 33 ms. */
export function summariseFrames(deltas) {
  const ms = deltas.reduce((a, b) => a + b, 0)
  return { fps: ms > 0 ? deltas.length / (ms / 1000) : 0, longFrames: deltas.filter((d) => d > 33).length }
}
