export function nameColor(text: string): string {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) >>> 0
  const hue = h % 360
  const s = 0.45
  const l = 0.35
  const a = s * Math.min(l, 1 - l)
  const f = (n: number): string => {
    const k = (n + hue / 30) % 12
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

export { hexRgb, inkFor } from '@shared/ink'
