export const EDIT_SECTIONS = ['cover', 'colours', 'title', 'cassette'] as const

export type EditSection = typeof EDIT_SECTIONS[number]

export function stepSection(current: EditSection, delta: 1 | -1): EditSection {
  const index = EDIT_SECTIONS.indexOf(current)
  const nextIndex = (index + delta + EDIT_SECTIONS.length) % EDIT_SECTIONS.length
  return EDIT_SECTIONS[nextIndex]
}
