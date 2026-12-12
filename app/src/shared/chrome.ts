/** One fixed scale for every side window's title bar and border, independent of window size (DIP). */
export const CHROME_SCALE = 0.55

/** Fixed DIP height of a side window's top bar. */
export const chromeBarPx = (barH: number): number => barH * CHROME_SCALE

/** Width / height of the part below the bar: the shape a bar window's body keeps at every size. */
export const bodyAspect = (designW: number, designH: number, barH: number): number => designW / (designH - barH)

/** Window height for a width: the body at its aspect plus the fixed bar. */
export const heightForWidth = (w: number, designW: number, designH: number, barH: number): number => w / bodyAspect(designW, designH, barH) + chromeBarPx(barH)

/** Window width for a height: the body (height minus the bar) at its aspect. */
export const widthForHeight = (h: number, designW: number, designH: number, barH: number): number => (h - chromeBarPx(barH)) * bodyAspect(designW, designH, barH)

/** Whole-window width / height at a window height `h`, for a body of `aspect` under a bar of `extraH`: what a native aspect lock needs. */
export const wholeAspect = (h: number, aspect: number, extraH: number): number => ((h - extraH) * aspect) / h

/** On-screen size (DIP) of every window's minimize and close button: the player's 19 design px. The one source of truth. */
export const CHROME_BTN_PX = 19

/** `r` resized to CHROME_BTN_PX on screen at CHROME_SCALE, keeping its centre (for the artwork windows' hit boxes over baked icons). */
export const chromeRect = (r: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } => {
  const d = CHROME_BTN_PX / CHROME_SCALE
  return { x: r.x + (r.w - d) / 2, y: r.y + (r.h - d) / 2, w: d, h: d }
}

/** Minimize and close hit boxes at CHROME_BTN_PX: close keeps its centre, minimize keeps its centre unless that would touch close, then it moves left to leave a 1 design px gap. */
export const chromePair = (min: { x: number; y: number; w: number; h: number }, close: { x: number; y: number; w: number; h: number }): { minimize: ReturnType<typeof chromeRect>; close: ReturnType<typeof chromeRect> } => {
  const c = chromeRect(close)
  const m = chromeRect(min)
  return { minimize: { ...m, x: Math.min(m.x, c.x - m.w - 1) }, close: c }
}
