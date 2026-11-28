import { EDIT_SECTIONS, type AlbumEditState, type EditSection } from '@shared/api'

export { EDIT_SECTIONS, type EditSection } from '@shared/api'

export const sectionOf = (state: Pick<AlbumEditState, 'section'>): EditSection => state.section ?? 'cover'

export function stepSection(current: EditSection, delta: 1 | -1): EditSection {
  const index = EDIT_SECTIONS.indexOf(current)
  const nextIndex = (index + delta + EDIT_SECTIONS.length) % EDIT_SECTIONS.length
  return EDIT_SECTIONS[nextIndex]
}
