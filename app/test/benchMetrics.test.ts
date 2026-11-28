import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aggregate, classify, cpuPct, parseStat, parseVmRssKB, summariseFrames } from '../../scripts/bench/metrics.mjs'

test('parseStat: utime + stime, ppid, plain comm', () => {
  const s = parseStat('42 (electron) S 7 42 42 0 -1 4194560 100 0 0 0 150 50 0 0 20 0 1 0 1 1 1')
  assert.deepEqual(s, { comm: 'electron', ppid: 7, ticks: 200 })
})

test('parseStat: comm with spaces and parentheses', () => {
  const s = parseStat('9 (Web Content (x) y) R 3 9 9 0 -1 0 0 0 0 0 10 5 0 0 20')
  assert.deepEqual(s, { comm: 'Web Content (x) y', ppid: 3, ticks: 15 })
})

test('parseVmRssKB: reads the VmRSS line, 0 when absent', () => {
  assert.equal(parseVmRssKB('Name:\tx\nVmRSS:\t  12345 kB\nThreads:\t1\n'), 12345)
  assert.equal(parseVmRssKB('Name:\tx\n'), 0)
})

test('classify: process type from a NUL-separated cmdline', () => {
  assert.equal(classify('/a/electron\0.\0--inspect=1'), 'main')
  assert.equal(classify('/a/electron\0--type=renderer\0--x'), 'renderer')
  assert.equal(classify('/a/electron\0--type=gpu-process'), 'gpu')
  assert.equal(classify('/a/electron\0--type=utility\0--utility-sub-type=network'), 'utility')
  assert.equal(classify('/a/electron\0--type=zygote'), 'utility')
  assert.equal(classify('/x/engine/target/release/engine-sidecar'), 'sidecar')
})

test('classify: Chromium rewrites its title, so args are space separated in one string', () => {
  assert.equal(classify('/opt/electron --type=renderer --enable-foo'), 'renderer')
  assert.equal(classify('/opt/electron --type=gpu-process --x\0\0'), 'gpu')
  assert.equal(classify('/opt/electron --type=utility --utility-sub-type=x'), 'utility')
  assert.equal(classify('/opt/electron --inspect=1'), 'main')
})

test('cpuPct: 100 * ticks / (clk * seconds), not core-normalised', () => {
  assert.equal(cpuPct(200, 100, 2), 100)
  assert.equal(cpuPct(400, 100, 2), 200)
  assert.equal(cpuPct(5, 100, 0), 0)
})

test('aggregate: sums per type plus total, zero for missing types', () => {
  assert.deepEqual(
    aggregate([{ type: 'renderer', value: 1.5 }, { type: 'renderer', value: 2 }, { type: 'main', value: 1 }]),
    { main: 1, renderer: 3.5, gpu: 0, utility: 0, sidecar: 0, total: 4.5 }
  )
})

test('summariseFrames: fps and frames slower than 33 ms', () => {
  assert.deepEqual(summariseFrames([16, 16, 50, 18]), { fps: 4 / 0.1, longFrames: 1 })
  assert.deepEqual(summariseFrames([]), { fps: 0, longFrames: 0 })
})
