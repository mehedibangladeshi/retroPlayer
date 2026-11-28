import type { AlbumEditSave, AlbumEditState } from '../../../shared/api'
import type { CassetteDesign } from '../../../shared/cassettes'
import { CSS_MAX, sanitizeCss, type SpineStyle } from '@shared/spineStyle'

export interface EditForm {
  design: CassetteDesign
  solid: boolean // spine is a solid colour instead of the cover crop
  spineColor: string
  ink: string | null // null = automatic
  text: string
  spineOffset: number
  token: string | null // latest picked cover, if any
  clearCover: boolean // Reset removes the saved custom cover on Save
  spineStyle?: SpineStyle
}

const defaultForm = (design: CassetteDesign): EditForm => ({
  design,
  solid: false,
  spineColor: '#c0392b',
  ink: null,
  text: '',
  spineOffset: 0.5,
  token: null,
  clearCover: false,
  spineStyle: undefined,
})

export const initialForm = (s: AlbumEditState): EditForm => ({
  ...defaultForm(s.design ?? 'red'),
  solid: !!s.custom.spineColor,
  spineColor: s.custom.spineColor ?? '#c0392b',
  ink: s.custom.ink ?? null,
  text: s.custom.text ?? '',
  spineOffset: s.custom.spineOffset ?? 0.5,
  spineStyle: s.custom.spineStyle ? { ...s.custom.spineStyle } : undefined,
})

export const resetForm = (form: EditForm): EditForm => ({ ...defaultForm(form.design), clearCover: true })

export const pickCover = (form: EditForm, token: string): EditForm => ({ ...form, token, clearCover: false })

/** Never includes custom.cover: a new cover goes only as coverToken. */
export function toSave(s: AlbumEditState, f: EditForm): AlbumEditSave {
  const text = f.text.trim()
  const custom: AlbumEditSave['custom'] = { spineOffset: f.spineOffset }
  if (f.solid) custom.spineColor = f.spineColor
  if (f.ink) custom.ink = f.ink
  if (text) custom.text = text
  if (f.spineStyle && Object.keys(f.spineStyle).length) custom.spineStyle = { ...f.spineStyle }
  return { dir: s.dir, design: f.design, custom, ...(f.token ? { coverToken: f.token } : {}), ...(f.clearCover ? { clearCover: true } : {}) }
}

export function cssError(css: string): string | null {
  if (css.length > CSS_MAX) return `CSS must be ${CSS_MAX} characters or fewer.`
  return sanitizeCss(css) === null ? 'Use supported CSS text properties and safe values only.' : null
}

/** Strip left edge in px -> offset 0..1 (0.5 when the strip fills the cover). */
export function offsetFromDrag(stripLeftPx: number, coverWidthPx: number, stripWidthPx: number): number {
  const range = coverWidthPx - stripWidthPx
  return range <= 0 ? 0.5 : Math.min(1, Math.max(0, stripLeftPx / range))
}

export const backgroundPosition = (offset: number): string => `${offset * 100}% 50%`
