export const SHELF_MARGIN = 24 // shelf padding (design px)
export const SCROLLBAR_H = 12 // horizontal scrollbar thickness, matches .rk-shelf::-webkit-scrollbar in RackView.css

/** Spine height for a shelf of height shelfH. The horizontal scrollbar sits inside the padding box, so the spines
 *  (stretched to the content box) end up this tall; spine width = height * SPINE_ASPECT. */
export const spineHeight = (shelfH: number): number => shelfH - 2 * SHELF_MARGIN - SCROLLBAR_H
