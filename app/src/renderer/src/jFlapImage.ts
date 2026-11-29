import type { FlapImagePick, FlapImageScope } from '@shared/jFlap'
import { validateImageBytes } from '@shared/jFlapImage'

/** Chromium supplies WebP decoding when nativeImage cannot. Main still validates and creates saved assets. */
export async function pickFlapImage(scope: FlapImageScope): Promise<FlapImagePick | null> {
  const pick = await window.retro.pickJFlapImage(scope)
  if (!pick || !('webp' in pick)) return pick
  validateImageBytes(pick.webp.length)
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(pick.webp)], { type: 'image/webp' }))
  try {
    if (bitmap.width < 1 || bitmap.height < 1 || bitmap.width > 10000 || bitmap.height > 10000) throw new Error('That image is invalid or too large (maximum 10000 pixels per side).')
    const canvas = document.createElement('canvas')
    // Retain the full composition for later re-cropping, bounded before allocating a canvas.
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image conversion is unavailable. Choose another image.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image conversion failed. Choose another image.')), 'image/jpeg', 0.9))
    return await window.retro.decodeJFlapImage({ ...scope, token: pick.token, jpeg: new Uint8Array(await jpeg.arrayBuffer()) })
  } finally { bitmap.close() }
}
