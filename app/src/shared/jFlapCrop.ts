export interface ImageSize { width: number; height: number }
export interface Crop { x: number; y: number; width: number; height: number }
const limit = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, n))
/** Source-pixel geometry shared by preview and main; every view covers the inner 440px square. */
export function clampCrop(size: ImageSize, crop?: Crop): Crop {
  if (![size.width, size.height].every(n => Number.isFinite(n) && n > 0)) throw Error('Invalid image size')
  const side = Math.min(size.width, size.height)
  if (!crop) return { x: (size.width - side) / 2, y: (size.height - side) / 2, width: side, height: side }
  if (![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite) || crop.width <= 0 || crop.width !== crop.height) throw Error('Invalid image crop')
  const width = limit(crop.width, side / 4, side)
  return { x: limit(crop.x, 0, size.width - width), y: limit(crop.y, 0, size.height - width), width, height: width }
}
export function zoomCrop(size: ImageSize, crop: Crop, zoom: number): Crop {
  if (!Number.isFinite(zoom)) throw Error('Invalid image zoom')
  const old = clampCrop(size, crop)
  const width = Math.min(size.width, size.height) / limit(zoom, 1, 4)
  return clampCrop(size, { x: old.x + (old.width - width) / 2, y: old.y + (old.height - width) / 2, width, height: width })
}
export function panCrop(size: ImageSize, crop: Crop, dx: number, dy: number): Crop {
  return clampCrop(size, { ...crop, x: crop.x - dx * crop.width / 440, y: crop.y - dy * crop.height / 440 })
}
/** Round once at save/preview, keeping the square entirely inside the bounded source. */
export function cropPixels(size: ImageSize, crop: Crop): Crop {
  const c = clampCrop(size, crop), width = Math.max(1, Math.round(c.width))
  return { x: limit(Math.round(c.x), 0, size.width - width), y: limit(Math.round(c.y), 0, size.height - width), width, height: width }
}
