export const ABOUT_PARAGRAPHS = [
  'Cassette Player Retro (CPR) is a joint effort by Alex and the Monsters and Mehedi Hasan Bangladeshi.',
  'Built to reconnect you with your music through album-focused listening. Discover overlooked tracks, appreciate entire albums, and fall in love with music again.',
  'More than a retro gimmick. A different way to experience music.',
] as const

export const BKASH_NUMBER = '01677001494'

export type InfoKind = 'about' | 'donate' | 'settings'
export const INFO_SIZES: Record<InfoKind, { width: number; height: number }> = {
  about: { width: 460, height: 340 },
  donate: { width: 420, height: 640 },
  settings: { width: 460, height: 360 }
}
type Rect = { x: number; y: number; width: number; height: number }

/** Centred over the player, kept on its display's work area. */
export function infoBounds(kind: InfoKind, parent: Rect, area: Rect): Rect {
  const width = Math.min(INFO_SIZES[kind].width, area.width)
  const height = Math.min(INFO_SIZES[kind].height, area.height) // a short work area clamps the height; the view scrolls
  const x = Math.round(parent.x + (parent.width - width) / 2)
  const y = Math.round(parent.y + (parent.height - height) / 2)
  return { x: Math.max(area.x, Math.min(x, area.x + area.width - width)), y: Math.max(area.y, Math.min(y, area.y + area.height - height)), width, height }
}
