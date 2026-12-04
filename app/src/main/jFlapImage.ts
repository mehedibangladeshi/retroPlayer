import { cropPixels } from '@shared/jFlapCrop'
import { FLAP_MAX_PAGES } from '@shared/jFlap'
import { MAX_IMAGE_BYTES, validateImageBytes } from '@shared/jFlapImage'
import { extname } from 'node:path'

export function validateFlapImage(file: string, bytes: number, size?: { width: number; height: number }): void {
  if (!/\.(jpg|jpeg|png|webp)$/i.test(extname(file))) throw new Error('Choose a JPG, PNG or WebP image.')
  validateImageBytes(bytes)
  if (size && (size.width < 1 || size.height < 1 || size.width > 10000 || size.height > 10000)) throw new Error('That image is invalid or too large (maximum 10000 pixels per side).')
}
export function centreCrop({ width, height }: { width: number; height: number }) {
  const side = Math.min(width, height)
  return { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side }
}

import { createHash, randomBytes } from 'node:crypto'
import type { FlapImagePick, FlapImageChoice, FlapImageScope, FlapState, ImagePage } from '@shared/jFlap'
interface ProcessedImage { jpeg: Uint8Array; source: Uint8Array; crop: ImagePage['crop']; size: { width: number; height: number } }
const imageName = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex').slice(0, 32) + '.jpg'
/** A main-owned pending image. Renderer gets only a preview and an opaque, single-session token. */
export function flapImages(current: () => FlapState) {
  let generation = 0
  let decode: (FlapImageScope & { token: string }) | null = null
  let pending: (ProcessedImage & FlapImageScope & { token: string }) | null = null
  function scope(value: unknown, authorized: boolean): FlapImageScope {
    const s = current()
    if (!authorized || !s.open || !s.eligible) throw new Error('J-Flap is no longer available')
    if (!value || typeof value !== 'object') throw new Error('Invalid image request')
    const arg = value as FlapImageScope
    if (arg.dir !== s.dir || arg.revision !== s.revision) throw new Error('Album changed; choose the image again')
    if (!Number.isInteger(arg.index) || arg.index < 0 || arg.index > s.pages.length || arg.index >= FLAP_MAX_PAGES) throw new Error('Invalid page')
    return { dir: arg.dir, revision: arg.revision, index: arg.index }
  }
  return {
    discard(): void { generation++; pending = null; decode = null },
    async pick(value: unknown, authorized: boolean, choose: () => Promise<ProcessedImage | { webp: Uint8Array } | null>): Promise<FlapImageChoice | null> {
      const at = scope(value, authorized)
      const request = ++generation
      decode = null
      const image = await choose()
      try { scope(at, authorized) } catch { return null }
      if (request !== generation || !image) return null
      if ('webp' in image) {
        decode = { ...at, token: randomBytes(16).toString('hex') }
        return { token: decode.token, webp: image.webp }
      }
      pending = { ...image, ...at, token: randomBytes(16).toString('hex') }
      return { token: pending.token, dataUrl: 'data:image/jpeg;base64,' + Buffer.from(image.source).toString('base64'), size: image.size, crop: image.crop }
    },
    decoded(value: unknown, authorized: boolean, process: (jpeg: Uint8Array) => ProcessedImage): FlapImagePick {
      const at = scope(value, authorized)
      const arg = value as Record<string, unknown>
      if (Object.keys(arg).some(k => !['dir', 'revision', 'index', 'token', 'jpeg'].includes(k))) throw new Error('Invalid image decode')
      if (!decode || arg.token !== decode.token || at.dir !== decode.dir || at.revision !== decode.revision || at.index !== decode.index) throw new Error('Image or page changed; choose the image again')
      const bytes = arg.jpeg
      if (!(bytes instanceof Uint8Array) || bytes.length < 4 || bytes.length > MAX_IMAGE_BYTES || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error('Invalid JPEG image reply')
      const image = process(bytes) // Main must decode and validate before accepting renderer bytes.
      pending = { ...image, ...at, token: randomBytes(16).toString('hex') }
      decode = null
      return { token: pending.token, dataUrl: 'data:image/jpeg;base64,' + Buffer.from(image.source).toString('base64'), size: image.size, crop: image.crop }
    },
    plan(value: unknown, authorized: boolean, render?: (source: Uint8Array, crop: ImagePage['crop']) => Uint8Array) {
      const at = scope(value, authorized)
      const arg = value as Record<string, unknown>
      if (Object.keys(arg).some(k => !['dir', 'revision', 'index', 'token', 'crop'].includes(k))) throw new Error('Invalid image save')
      if (!pending || arg.token !== pending.token || at.dir !== pending.dir || at.revision !== pending.revision || at.index !== pending.index) throw new Error('Image or page changed; choose the image again')
      let crop = pending.crop, jpeg = pending.jpeg
      if (arg.crop !== undefined) {
        const requested = arg.crop as ImagePage['crop']
        if (!requested || typeof requested !== 'object') throw Error('Invalid image crop')
        crop = cropPixels(pending.size, requested)
        // Reject untrusted out-of-range coordinates instead of silently saving another composition.
        if (Object.keys(crop).some(k => Math.abs(crop[k as keyof typeof crop] - requested[k as keyof typeof crop]) > 0.51)) throw Error('Invalid image crop')
        if (!render) throw Error('Image crop rendering unavailable')
        jpeg = render(pending.source, crop)
      }
      const page: ImagePage = { type: 'image', image: imageName(jpeg), source: imageName(pending.source), crop }
      return { page, writes: [{ name: page.image, bytes: jpeg }, { name: page.source, bytes: pending.source }] }
    }
  }
}

import type { RackFile } from './rack'
/** Publish only after durable writes succeed; a failed save leaves the pending image available for retry. */
export function saveFlapImage(file: RackFile, state: FlapState, index: number, page: ImagePage, persist: (next: RackFile) => void): RackFile {
  const entry = file.entries.find(e => e.dir === state.dir)
  if (!entry) throw new Error('Album is no longer in the rack')
  const pages = [...(entry.custom?.pages ?? [])]
  pages.splice(index, 1, page)
  const next = { ...file, entries: file.entries.map(e => e === entry ? { ...e, custom: { ...e.custom, pages } } : e) }
  persist(next)
  return next
}
