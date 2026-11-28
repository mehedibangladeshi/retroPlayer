import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CASSETTE_DESIGNS } from '../src/shared/cassettes.ts'
import { cassetteFiles, nowPlayingDesign, PAGE_SIZE, pageStart, stepPage, wheelDir, stepOne } from '../src/renderer/src/views/cassetteDesign.ts'

test('cassetteFiles: null is the original cassette', () => {
  assert.deepEqual(cassetteFiles(null), { base: 'png/cassette-base.png', mid: 'png/cassette-mid.png', reel: 'png/cassette-reel.png' })
})

test('cassetteFiles: every design maps to its own set', () => {
  for (const d of CASSETTE_DESIGNS)
    assert.deepEqual(cassetteFiles(d), { base: `png/cassette-${d}-base.png`, mid: `png/cassette-${d}-mid.png`, reel: `png/cassette-${d}-reel.png` })
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rack = (nowPlaying: string | null, spines: any[]): any => ({ sort: 'custom', spines, nowPlaying })

test('nowPlayingDesign', () => {
  const spines = [{ dir: '/a', design: 'red' }, { dir: '/b', design: null }]
  assert.equal(nowPlayingDesign(rack(null, spines)), null)
  assert.equal(nowPlayingDesign(rack('/zzz', spines)), null)
  assert.equal(nowPlayingDesign(rack('/b', spines)), null)
  assert.equal(nowPlayingDesign(rack('/a', spines)), 'red')
})

test('paging helpers use four-item pages and preserve the slot', () => {
  assert.equal(PAGE_SIZE, 4)
  assert.equal(pageStart(0), 0)
  assert.equal(pageStart(3), 0)
  assert.equal(pageStart(4), 4)
  assert.equal(stepPage(2, 1, 10), 6)
  assert.equal(stepPage(6, -1, 10), 2)
  assert.equal(stepPage(8, 1, 10), 9)
  assert.equal(stepPage(9, 1, 10), 9)
  assert.equal(stepPage(0, -1, 10), 0)
})

test('paging helpers clamp empty, single-item, and invalid indices', () => {
  assert.equal(stepPage(0, 1, 0), 0)
  assert.equal(stepPage(0, -1, 1), 0)
  assert.equal(stepPage(100, 1, 5), 4)
  assert.equal(stepPage(-5, -1, 5), 0)
  assert.equal(stepOne(0, -1, 0), 0)
  assert.equal(stepOne(0, 1, 1), 0)
  assert.equal(stepOne(99, 1, 5), 4)
  assert.equal(stepOne(-2, -1, 5), 0)
})

test('wheelDir follows the dominant axis and ignores tiny deltas', () => {
  assert.equal(wheelDir(3, 2), 1)
  assert.equal(wheelDir(-3, 2), -1)
  assert.equal(wheelDir(2, -3), -1)
  assert.equal(wheelDir(0.5, 0.2), 0)
  assert.equal(wheelDir(-0.2, 0.9), 0)
  assert.equal(wheelDir(1, -1), 1)
})
