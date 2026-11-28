import type { ImagePage } from './jFlap'
export const FLAP_IMAGE_NAME = /^[a-f0-9]{32}\.jpg$/
/** Disk reads accept only main's bare hashed JPEG names and bounded source-pixel crop data. */
export function imagePage(value: unknown): ImagePage | undefined {
  if (!value || typeof value !== 'object') return
  const p = value as ImagePage
  if (p.type !== 'image' || typeof p.image !== 'string' || !FLAP_IMAGE_NAME.test(p.image) || typeof p.source !== 'string' || !FLAP_IMAGE_NAME.test(p.source)) return
  const c = p.crop
  if (!c || ![c.x, c.y, c.width, c.height].every(Number.isInteger) || c.x < 0 || c.y < 0 || c.width < 1 || c.width !== c.height || c.x + c.width > 2000 || c.y + c.height > 2000) return
  return { type: 'image', image: p.image, source: p.source, crop: { x: c.x, y: c.y, width: c.width, height: c.height } }
}
