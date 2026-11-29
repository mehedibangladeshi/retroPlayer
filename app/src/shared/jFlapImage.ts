import type { ImagePage } from './jFlap'
import { cropPixels, type Crop, type ImageSize } from '@shared/jFlapCrop'
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
/** Cheap stop-gap before native/Chromium decoding; dimensions still need validation after decode. */
export function validateImageBytes(bytes: number): void {
  if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_IMAGE_BYTES) throw new Error('Choose an image up to 10 MB.')
}
export const FLAP_IMAGE_NAME = /^[a-f0-9]{32}\.jpg$/
/** Stored coordinates are untrusted until checked against the decoded source. */
export function storedImageCrop(size: ImageSize, crop: Crop): Crop {
  const pixels = cropPixels(size, crop)
  if ((Object.keys(pixels) as (keyof Crop)[]).some(key => pixels[key] !== crop[key])) throw Error('Invalid stored image crop. Choose another image.')
  return pixels
}
/** Disk reads accept only main's bare hashed JPEG names and bounded source-pixel crop data. */
export function imagePage(value: unknown): ImagePage | undefined {
  if (!value || typeof value !== 'object') return
  const p = value as ImagePage
  if (p.type !== 'image' || typeof p.image !== 'string' || !FLAP_IMAGE_NAME.test(p.image) || typeof p.source !== 'string' || !FLAP_IMAGE_NAME.test(p.source)) return
  const c = p.crop
  if (!c || ![c.x, c.y, c.width, c.height].every(Number.isInteger) || c.x < 0 || c.y < 0 || c.width < 1 || c.width !== c.height || c.x + c.width > 2000 || c.y + c.height > 2000) return
  return { type: 'image', image: p.image, source: p.source, crop: { x: c.x, y: c.y, width: c.width, height: c.height } }
}
