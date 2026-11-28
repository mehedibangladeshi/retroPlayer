export const ACCENT_FALLBACK = '#42c3e6'
export const ACCENT_PRESETS = ['#e0709a', '#e8845c', '#e3b04b', '#8fcf8a', '#4fc2b0', '#6fb7d8', '#8f9cf0', '#b08be0'] as const
export const accentColour = (value: unknown): string | undefined => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined
export const albumAccent = (explicit: string | undefined, swatches: string[]): string => accentColour(explicit) ?? swatches[0] ?? ACCENT_FALLBACK

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  if (!d) return [0, 0, l]
  const s = l > .5 ? d / (2 - max - min) : d / (max + min)
  const h = (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60
  return [h, s, l]
}
function toned(h: number, s: number, l: number): string {
  s = Math.min(.8, Math.max(.45, s)); l = Math.min(.7, Math.max(.58, l))
  return '#' + [0, 8, 4].map(n => {
    const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0')
  }).join('')
}
/** Mockup quantization: RGBA, every fourth pixel, 3 bits/channel, score then RGB separation.
 * Ignore transparent and achromatic samples rather than invent a hue for grayscale covers.
 * Numeric bucket tie-breaks keep the result independent of pixel encounter order.
 */
export function coverColours(rgba: Uint8Array): string[] {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  for (let i = 0; i + 3 < rgba.length; i += 16) {
    if (rgba[i + 3] < 128) continue
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    bucket.n++; bucket.r += r; bucket.g += g; bucket.b += b
    buckets.set(key, bucket)
  }
  const candidates = [...buckets].map(([key, c]) => {
    const r = c.r / c.n, g = c.g / c.n, b = c.b / c.n, [h, s, l] = hsl(r, g, b)
    return { key, r, g, b, h, s, l, score: c.n * (.25 + s) * (l > .9 || l < .1 ? .2 : 1) }
  }).filter(c => c.s >= .05).sort((a, b) => b.score - a.score || a.key - b.key)
  const chosen: typeof candidates = []
  for (const c of candidates) {
    if (chosen.every(o => Math.hypot(o.r - c.r, o.g - c.g, o.b - c.b) > 70)) chosen.push(c)
    if (chosen.length === 5) break
  }
  return [...new Set(chosen.map(c => toned(c.h, c.s, c.l)))]
}
