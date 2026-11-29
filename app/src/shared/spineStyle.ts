// Per-album spine text style, including a small user-written CSS field.
// The CSS is hostile input: it is validated against a property allowlist with
// per-property value bounds, and only ever applied through React's style object
// (never a raw style attribute or HTML).

import { hexRgb, inkFor } from '@shared/spineColor'

export type SpineStyle = {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  align?: 'start' | 'center' | 'end'
  size?: 'small' | 'medium' | 'large'
  border?: { width: 'thin' | 'medium' | 'thick'; color?: string }
  css?: string
}

export const CSS_MAX = 300
export const SPINE_SIZE_SCALE = { small: 0.75, medium: 1, large: 1.25 } as const
const BORDER_WIDTH_EM = { thin: 0.06, medium: 0.12, thick: 0.2 } as const
const HEX_COLOR = /^#[0-9a-f]{6}$/i

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k)

// Belt and braces: the charset below already excludes most of these.
const BANNED = ['url(', 'image-set(', '@', 'expression(', 'javascript:', '<', '>', '\\', '/*', '*/', '{', '}', 'var(', 'env(', 'attr(']
const DECL = /^(-?[a-z][a-z-]*)\s*:\s*(\S.*)$/
// Value charset: no ':', ';', '/', '!', '\\', braces, angle brackets or '@'.
const VALUE = /^[a-z0-9#%.,'"() +-]+$/

// Numbers: at most 3 integer and 3 fraction digits, no exponent.
const N = '(?:\\d{1,3}(?:\\.\\d{1,3})?|\\.\\d{1,3})'
const NUM = new RegExp(`^-?${N}$`)
const PCT = new RegExp(`^(-?${N})%$`)
const LEN = new RegExp(`^(-?${N})(px|em|rem)?$`)
const EM_PX = 16

function num(t: string, min: number, max: number): boolean {
  return NUM.test(t) && +t >= min && +t <= max
}
function pct(t: string, min: number, max: number): boolean {
  const m = PCT.exec(t)
  return !!m && +m[1] >= min && +m[1] <= max
}
/** A length in px/em/rem (only 0 may be unitless), bounded in px with em = 16px. */
function len(t: string, max: number, min = -max): boolean {
  const m = LEN.exec(t)
  if (!m || (!m[2] && +m[1] !== 0)) return false
  const px = m[2] === 'em' || m[2] === 'rem' ? +m[1] * EM_PX : +m[1]
  return px >= min && px <= max
}

/** Splits on sep at paren depth 0; null when parens are unbalanced. */
function splitTop(s: string, sep: string): string[] | null {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    else if (ch === ')' && --depth < 0) return null
    if (ch === sep && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  return depth === 0 ? [...out, cur] : null
}
const toks = (v: string): string[] => splitTop(v, ' ') ?? []

const COLOR_FN = /^(?:rgba?|hsla?)\(([^()]*)\)$/
const COLOR_ARG = new RegExp(`^-?${N}(?:%|deg)?$`)
function color(t: string): boolean {
  if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(t) || /^[a-z]+$/.test(t)) return true
  const m = COLOR_FN.exec(t)
  if (!m) return false
  const args = m[1].split(/[ ,]+/)
  return args.length >= 3 && args.length <= 4 && args.every((a) => COLOR_ARG.test(a))
}

const SHADOW_MAX = 20
/** `x y [blur] [color]` with each length bounded and blur non-negative. */
function shadow(s: string): boolean {
  const t = toks(s)
  const lens = t.filter((x) => LEN.test(x))
  const rest = t.filter((x) => !LEN.test(x))
  if (lens.length < 2 || lens.length > 3 || rest.length > 1 || !rest.every(color)) return false
  return len(lens[0], SHADOW_MAX) && len(lens[1], SHADOW_MAX) && (lens.length < 3 || len(lens[2], SHADOW_MAX, 0))
}

const FILTER_FN = /^([a-z-]+)\((.*)\)$/
function filterFn(t: string): boolean {
  const m = FILTER_FN.exec(t)
  if (!m) return false
  const [, f, a] = m
  if (f === 'blur') return len(a, 20, 0)
  if (f === 'brightness' || f === 'contrast') return num(a, 0, 3) || pct(a, 0, 300)
  if (f === 'drop-shadow') return shadow(a)
  return false
}

const keywords = (v: string): boolean => {
  const t = toks(v)
  return t.length <= 4 && t.every((x) => /^[a-z-]+$/.test(x))
}
const spacing = (v: string): boolean => v === 'normal' || len(v, 20)

// Text look only: nothing that moves, sizes or layers the element, or loads anything.
// Each validator gets the canon() form of the value.
const PROPS: Record<string, (v: string) => boolean> = {
  'letter-spacing': spacing,
  'word-spacing': spacing,
  'line-height': (v) => v === 'normal' || num(v, 0.5, 3) || (/[a-z]$/.test(v) && len(v, 48, 0)),
  'text-shadow': (v) => {
    if (v === 'none') return true
    const list = splitTop(v, ',')
    return !!list && list.length <= 3 && list.every(shadow)
  },
  'text-transform': keywords,
  'text-decoration-color': color,
  'text-decoration-style': keywords,
  'text-decoration-thickness': (v) => v === 'auto' || v === 'from-font' || len(v, 20, 0),
  'text-underline-offset': (v) => v === 'auto' || len(v, 20),
  color,
  opacity: (v) => num(v, 0, 1),
  'font-family': (v) => (splitTop(v, ',') ?? ['(']).every((f) => /^'[^'()]*'$|^"[^"()]*"$|^[a-z0-9 -]+$/.test(f)),
  'font-variant': keywords,
  'font-stretch': (v) => /^[a-z-]+$/.test(v) || pct(v, 50, 200),
  'font-synthesis': keywords,
  '-webkit-text-stroke': (v) => {
    const t = toks(v)
    return t.length >= 1 && t.length <= 2 && t.filter((x) => LEN.test(x)).length <= 1 &&
      t.every((x) => (LEN.test(x) ? len(x, 20, 0) : color(x)))
  },
  '-webkit-text-stroke-color': color,
  '-webkit-text-stroke-width': (v) => len(v, 20, 0),
  filter: (v) => {
    if (v === 'none') return true
    const t = splitTop(v, ' ')
    return !!t && t.length >= 1 && t.length <= 2 && t.every(filterFn)
  }
}

// Spaces inside parens and around commas go; spaces between tokens stay.
const canon = (v: string): string => v.replace(/\( +/g, '(').replace(/ +\)/g, ')').replace(/ *, */g, ',')

/** Normalised `prop: value; prop: value`, '' for none, or null if anything is unsafe, unbounded or too long. */
export function sanitizeCss(s: string): string | null {
  if (typeof s !== 'string' || s.length > CSS_MAX) return null
  // Printable ASCII only: kills control chars, NUL, newlines, tabs and unicode lookalikes.
  if (!/^[\x20-\x7e]*$/.test(s)) return null
  const lower = s.toLowerCase()
  if (BANNED.some((b) => lower.replace(/ +/g, '').includes(b))) return null
  const out: string[] = []
  for (const part of lower.split(';')) {
    const decl = part.trim()
    if (!decl) continue
    const m = DECL.exec(decl)
    if (!m || !own(PROPS, m[1])) return null
    const value = m[2].replace(/ +/g, ' ').trim()
    if (!VALUE.test(value) || !PROPS[m[1]](canon(value))) return null
    out.push(`${m[1]}: ${value}`)
  }
  return out.join('; ')
}

const isAlign = (v: unknown): v is NonNullable<SpineStyle['align']> => v === 'start' || v === 'center' || v === 'end'
const isSize = (v: unknown): v is NonNullable<SpineStyle['size']> => typeof v === 'string' && own(SPINE_SIZE_SCALE, v)

/** Keeps only the valid fields of a stored or IPC spine style; undefined when none survive. Never throws. */
export function parseSpineStyle(v: unknown): SpineStyle | undefined {
  try {
    if (!v || typeof v !== 'object') return undefined
    const proto = Object.getPrototypeOf(v)
    if (proto !== Object.prototype && proto !== null) return undefined
    // Own data properties only: no inherited keys, no getters.
    const get = (k: string): unknown => {
      const d = Object.getOwnPropertyDescriptor(v, k)
      return d && 'value' in d ? d.value : undefined
    }
    const s: SpineStyle = {}
    for (const k of ['bold', 'italic', 'underline'] as const) {
      const b = get(k)
      if (typeof b === 'boolean') s[k] = b
    }
    const align = get('align')
    if (isAlign(align)) s.align = align
    const size = get('size')
    if (isSize(size)) s.size = size
    const border = get('border')
    if (border && typeof border === 'object') {
      const proto = Object.getPrototypeOf(border)
      if (proto === Object.prototype || proto === null) {
        const width = Object.getOwnPropertyDescriptor(border, 'width')?.value
        const color = Object.getOwnPropertyDescriptor(border, 'color')?.value
        if (width === 'thin' || width === 'medium' || width === 'thick') {
          s.border = { width }
          if (typeof color === 'string' && HEX_COLOR.test(color)) s.border.color = color
        }
      }
    }
    const css = get('css')
    if (typeof css === 'string') {
      const clean = sanitizeCss(css)
      if (clean) s.css = clean
    }
    return Object.keys(s).length ? s : undefined
  } catch {
    return undefined
  }
}

// '-webkit-text-stroke' -> 'WebkitTextStroke', 'letter-spacing' -> 'letterSpacing'
const camel = (p: string): string => p.split('-').map((w, i) => (i ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join('')

/** React style object for the spine text. Re-validates everything: the stored style is never trusted. */
export function spineTextStyle(input?: SpineStyle, ink?: string): Record<string, string | number> {
  // Snapshot once: getters ignored, nothing throws, each field read a single time.
  const s = parseSpineStyle(input)
  const style: Record<string, string | number> = {
    fontWeight: s?.bold === true ? 700 : 300,
    fontStyle: s?.italic === true ? 'italic' : 'normal',
    textDecoration: s?.underline === true ? 'underline' : 'none',
    textAlign: isAlign(s?.align) ? s.align : 'center',
    '--spine-scale': SPINE_SIZE_SCALE[isSize(s?.size) ? s.size : 'medium']
  }
  const clean = typeof s?.css === 'string' ? sanitizeCss(s.css) : null
  if (clean) {
    for (const decl of clean.split('; ')) {
      const i = decl.indexOf(': ')
      style[camel(decl.slice(0, i))] = decl.slice(i + 2)
    }
  }
  if (s?.border) {
    // The border stroke overrides any -webkit-text-stroke from custom CSS.
    const fontColor = typeof ink === 'string' && HEX_COLOR.test(ink) ? ink : '#f4f4f0'
    const borderColor = s.border.color ?? inkFor(hexRgb(fontColor))
    style.WebkitTextStroke = `${BORDER_WIDTH_EM[s.border.width]}em ${borderColor}`
    style.paintOrder = 'stroke fill'
  }
  return style
}
