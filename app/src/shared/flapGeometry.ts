// J-Flap vertical layout inside a window whose height (main process) is page + FLAP_OLD_BAR.
// A shorter bar frees spare space at the bottom; it pays for a thicker bottom border so the page area stays the same.
export const FLAP_OLD_BAR = 34
export const FLAP_BAR = 26
const PAGE = 794
const BASE_BORDER = 2 // design px

export function flapGeometry(windowH: number) {
  const page = windowH - FLAP_OLD_BAR
  const scale = page / PAGE
  const bottomGap = FLAP_OLD_BAR - FLAP_BAR
  return { bar: FLAP_BAR, page, scale, bottomGap, borderBottom: BASE_BORDER * scale + bottomGap }
}
