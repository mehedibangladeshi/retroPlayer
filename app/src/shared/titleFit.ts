export interface TitleFit { fontPx: number; lines: 1 | 2; ellipsis: boolean }

/**
 * Pick the size and line count for a title in a box (all in design px). Width scales linearly with font size,
 * so one measurement at basePx is enough. Order: one line at normal size, else two shrunk lines if the box is
 * tall enough, else one shrunk line, with an ellipsis only below minPx.
 */
export function fitTitle(o: { textWidthAtBase: number; boxW: number; boxH: number; basePx?: number; minPx?: number; lineHeightRatio?: number }): TitleFit {
  const { textWidthAtBase: tw, boxW, boxH, minPx = 9, lineHeightRatio: lh = 1.2 } = o
  const base = Math.min(o.basePx ?? 19, boxH / lh) // a thin box caps the size by height
  const at = (px: number): number => (tw * px) / (o.basePx ?? 19)
  if (at(base) <= boxW) return { fontPx: base, lines: 1, ellipsis: false }
  // Largest size from ~80% down to 12px that holds two lines; 0.9 leaves slack for ragged word wrapping.
  for (let two = Math.max(12, base * 0.8); two >= 12; two -= 0.5) {
    if (2 * two * lh <= boxH && at(two) <= 2 * boxW * 0.9) return { fontPx: two, lines: 2, ellipsis: false }
  }
  const px = Math.floor(((base * boxW) / at(base)) * 10) / 10
  return px >= minPx ? { fontPx: px, lines: 1, ellipsis: false } : { fontPx: minPx, lines: 1, ellipsis: true }
}
