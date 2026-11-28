import type { CassetteDesign } from '../../../shared/cassettes'
import type { RackState } from '../../../shared/rack'

export const PAGE_SIZE = 4

export function pageStart(index: number, per = PAGE_SIZE): number {
  return Math.floor(index / per) * per
}

export function stepPage(index: number, dir: -1 | 1, total: number, per = PAGE_SIZE): number {
  if (total <= 0) return 0
  const clamped = Math.max(0, Math.min(index, total - 1))
  const target = pageStart(clamped, per) + dir * per + (clamped % per)
  return Math.max(0, Math.min(target, total - 1))
}

export function wheelDir(deltaX: number, deltaY: number): -1 | 0 | 1 {
  const delta = Math.abs(deltaX) >= Math.abs(deltaY) ? deltaX : deltaY
  if (Math.abs(delta) < 1) return 0
  return delta > 0 ? 1 : -1
}

export function stepOne(index: number, dir: -1 | 1, total: number): number {
  if (total <= 0) return 0
  return Math.max(0, Math.min(index + dir, total - 1))
}

/** Cassette layer files (relative to assets/ui); null is the original cassette. */
export function cassetteFiles(design: CassetteDesign | null): { base: string; mid: string; reel: string } {
  const p = design ? `png/cassette-${design}-` : 'png/cassette-'
  return { base: `${p}base.png`, mid: `${p}mid.png`, reel: `${p}reel.png` }
}

/** Design of the album in the deck; null for a single file, nothing, or an album with no design. */
export const nowPlayingDesign = (rack: RackState): CassetteDesign | null =>
  rack.spines.find((s) => s.dir === rack.nowPlaying)?.design ?? null
