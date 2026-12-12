import type { Spine } from './rack'
import { plainTitle } from '@shared/titleMarkup'

export function filterSpines(spines: Spine[], query: string): Spine[] {
  const term = query.trim().toLowerCase()
  if (!term) return spines
  return spines.filter((spine) => plainTitle(spine.searchText ?? spine.text).toLowerCase().includes(term))
}

/** Whether an event closes the rack search. A `click` (after the spine's own handler) closes it, never `pointerdown`,
 *  which would swap the filtered spines out from under the cursor before the click lands; `blur` never does. */
export function closesSearch(e: { type: string; key?: string }, insideBox: boolean, onSpine = false): boolean {
  // A spine click (load/preview) keeps the query and the filtered shelf; only other outside clicks close it.
  if (e.type === 'click') return !insideBox && !onSpine
  return e.type === 'keydown' && e.key === 'Escape'
}
