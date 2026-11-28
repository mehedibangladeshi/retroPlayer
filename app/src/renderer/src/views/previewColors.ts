import { hexRgb, inkFor, nameColor } from '@shared/spineColor'
import { plainTitle } from '@shared/titleMarkup'
import type { EditForm } from './editForm'

export function previewColors(form: Pick<EditForm, 'spineMode' | 'spineColor' | 'ink' | 'text'>, hasCover: boolean): { bg: string; ink: string } {
  const solid = form.spineMode === 'solid'
  const bg = solid ? form.spineColor : nameColor(plainTitle(form.text))
  // Cover pixels are sampled only in main; retain the light preview ink until Save.
  const ink = form.ink ?? (hasCover && !solid ? '#f4f4f0' : inkFor(hexRgb(bg)))
  return { bg, ink }
}

/** Cover preview ink is an approximation, so start an explicit pick at neutral white. */
export function customInkSeed(form: Pick<EditForm, 'spineMode' | 'spineColor' | 'ink' | 'text'>, hasCover: boolean): string {
  return form.ink ?? (form.spineMode === 'cover' && hasCover ? '#ffffff' : previewColors(form, false).ink)
}
