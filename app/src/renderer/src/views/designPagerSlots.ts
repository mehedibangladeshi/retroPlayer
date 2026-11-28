/** Keep empty slots on the last page so its tiles retain their width. */
export function pageSlots(designs: string[], start: number, size: number): (string | null)[] {
  return Array.from({ length: size }, (_, slot) => designs[start + slot] ?? null)
}
