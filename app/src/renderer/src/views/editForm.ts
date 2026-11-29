import type { AlbumEditSave, AlbumEditState } from '../../../shared/api'
import { BLANK_ALBUM_TITLE, EDIT_SECTIONS, type EditSection } from '@shared/api'
import type { CassetteDesign } from '../../../shared/cassettes'
import type { SpineStyle } from '@shared/spineStyle'
import { plainTitle } from '@shared/titleMarkup'

export interface EditForm {
  design: CassetteDesign
  spineMode: 'cover' | 'solid'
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
  spineMode: 'cover',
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
  spineMode: s.custom.spineColor !== undefined ? 'solid' : 'cover',
  spineColor: (s.custom.spineColor ?? '#c0392b').toLowerCase(),
  ink: s.custom.ink ? s.custom.ink.toLowerCase() : null,
  text: s.custom.text ?? s.defaultText,
  spineOffset: s.custom.spineOffset ?? 0.5,
  spineStyle: s.custom.spineStyle ? { ...s.custom.spineStyle } : undefined,
})

export const resetForm = (form: EditForm, defaultText = ''): EditForm => ({ ...defaultForm(form.design), text: defaultText, clearCover: true })

export const pickCover = (form: EditForm, token: string): EditForm => ({ ...form, token, clearCover: false })

// One update keeps a colour pick from being lost behind a separate mode toggle.
export const pickSpineColor = (form: EditForm, hex: string): EditForm => ({ ...form, spineColor: hex.toLowerCase(), spineMode: 'solid' })

export const pickInk = (form: EditForm, hex: string | null): EditForm => ({ ...form, ink: hex ? hex.toLowerCase() : null })

export function pickBorderWidth(form: EditForm, width: NonNullable<SpineStyle['border']>['width'] | 'none'): EditForm {
  const spineStyle = { ...form.spineStyle }
  if (width === 'none') delete spineStyle.border
  else spineStyle.border = { ...spineStyle.border, width }
  return { ...form, spineStyle: Object.keys(spineStyle).length ? spineStyle : undefined }
}

// The colour itself is the Custom flag; Auto has no colour property.
export function pickBorderColor(form: EditForm, hex: string | null): EditForm {
  const border = form.spineStyle?.border
  if (!border) return form
  return { ...form, spineStyle: { ...form.spineStyle, border: { width: border.width, ...(hex ? { color: hex.toLowerCase() } : {}) } } }
}

/** Match main's rejection of titles that contain markup but no visible text. */
export const effectiveTitle = (text: string, defaultText: string): string => plainTitle(text).trim() ? text.trim() : defaultText

/** Mixtapes edit their name, cover and spine, without the folder cassette-design field. */
export const sectionsFor = (state: Pick<AlbumEditState, 'kind'>): readonly EditSection[] =>
  state.kind === 'mixtape' ? EDIT_SECTIONS.filter((section) => section !== 'cassette') : EDIT_SECTIONS

/** Never includes custom.cover: a new cover goes only as coverToken. */
export function toSave(s: AlbumEditState, f: EditForm): AlbumEditSave {
  const text = f.text.trim().slice(0, 200)
  if (!plainTitle(text).trim()) throw new Error(BLANK_ALBUM_TITLE)
  const custom: AlbumEditSave['custom'] = { spineOffset: f.spineOffset }
  if (f.spineMode === 'solid') custom.spineColor = f.spineColor.toLowerCase()
  if (f.ink) custom.ink = f.ink.toLowerCase()
  if (text && text !== s.defaultText.trim()) custom.text = text.slice(0, 200)
  if (f.spineStyle && Object.keys(f.spineStyle).length) custom.spineStyle = { ...f.spineStyle }
  return { dir: s.dir, design: f.design, custom, ...(f.token ? { coverToken: f.token } : {}), ...(f.clearCover ? { clearCover: true } : {}) }
}

/** Strip left edge in px -> offset 0..1 (0.5 when the strip fills the cover). */
export function offsetFromDrag(stripLeftPx: number, coverWidthPx: number, stripWidthPx: number): number {
  const range = coverWidthPx - stripWidthPx
  return range <= 0 ? 0.5 : Math.min(1, Math.max(0, stripLeftPx / range))
}

export const backgroundPosition = (offset: number): string => `${offset * 100}% 50%`
