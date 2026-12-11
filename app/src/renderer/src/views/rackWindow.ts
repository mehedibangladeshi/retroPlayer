/** Shelf measurements are unscaled CSS pixels; end is exclusive. */
export function visibleRange({ scrollLeft, viewportWidth, itemWidth, gap, padding, count, overscan }: {
  scrollLeft: number
  viewportWidth: number
  itemWidth: number
  gap: number
  padding: number
  count: number
  overscan: number
}): { start: number; end: number } {
  const pitch = itemWidth + gap
  const left = Math.max(0, scrollLeft)
  const first = Math.max(0, Math.floor((left - padding) / pitch))
  const last = Math.max(0, Math.ceil((left + viewportWidth - padding) / pitch))
  return { start: Math.min(count, Math.max(0, first - overscan)), end: Math.min(count, last + overscan) }
}

/** Keep active spines mounted even when they are outside the viewport window. */
export function mountedIndices(range: { start: number; end: number }, pinned: readonly number[], count: number): number[] {
  const indices = new Set<number>()
  for (let i = range.start; i < Math.min(range.end, count); i++) indices.add(i)
  for (const i of pinned) {
    if (i >= 0 && i < count) indices.add(i)
  }
  return [...indices].sort((a, b) => a - b)
}

/** scrollLeft that brings item `index` to the left edge of the shelf (past its padding), so it is inside visibleRange. */
export function scrollLeftForIndex(index: number, { itemWidth, gap, padding }: { itemWidth: number; gap: number; padding: number }): number {
  return Math.max(0, padding + index * (itemWidth + gap) - padding)
}
