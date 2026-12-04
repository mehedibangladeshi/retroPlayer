import { FLAP_MAX_PAGES, type FlapPage } from '@shared/jFlap'

// J-Flap window = bar + border + page area + border. The border is the same thickness on all four edges (real px).
// The window is sized by the main process (flapBounds) so the page area itself keeps its old size.
export const FLAP_BAR = 26
export const FLAP_BORDER = 10
const PAGE = 794

export function flapGeometry(windowH: number) {
  const page = windowH - FLAP_BAR - 2 * FLAP_BORDER
  return { bar: FLAP_BAR, border: FLAP_BORDER, page, scale: page / PAGE }
}

/** Pages laid out in the strip (up to the maximum); the window itself only ever shows three. */
export const flapShownPages = (open: boolean, filled: number, reveal: boolean): number =>
  !open ? 0 : filled === 0 ? 1 : Math.min(FLAP_MAX_PAGES, filled + (reveal ? 1 : 0))

/** Where the selected page lands after moving it by delta, or null when the move does not apply. */
export const flapMoveTarget = (index: number, count: number, delta: -1 | 1): number | null =>
  index < 0 || index >= count || index + delta < 0 || index + delta >= count ? null : index + delta

export const flapClamp = (index: number, count: number): number => Math.max(0, Math.min(index, count - 1))

/** A click or focus selects a real page only, never the blank "next" page. */
export const flapSelect = (index: number, count: number): number | null => Number.isInteger(index) && index >= 0 && index < count ? index : null

export const flapPageKey = (page: FlapPage): string => page.type === 'image' ? `i:${page.image}` : `t:${page.title ?? ''}\n${page.description ?? ''}`

export interface FlapPendingMove { from: number; target: number; revision: number; keys: string[] }

/** The move IPC resolves void whether or not it applied, so judge by the next state: null while the revision is unchanged. */
export function flapSettle(p: FlapPendingMove, revision: number, pages: FlapPage[]): number | null {
  if (revision === p.revision) return null
  return pages[p.target] && flapPageKey(pages[p.target]) === p.keys[p.from] && p.target !== p.from ? p.target : flapClamp(p.from, pages.length)
}

/** Smallest scroll that shows the whole page (design scale s), or the current position when already visible. */
export function flapScrollLeft(index: number, scrollLeft: number, viewWidth: number, scale: number): number {
  const left = index * 792 * scale, right = left + 794 * scale
  return left < scrollLeft ? left : right > scrollLeft + viewWidth ? right - viewWidth : scrollLeft
}
