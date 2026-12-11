export function playlistHeading(album: { artist?: string | null; title?: string | null }): string {
  return [album.artist, album.title].filter(Boolean).join(' – ')
}

/** Rendered lines of the heading box (1 to 3), from its height minus the padding and border below the text. */
export function headingLines(boxHeight: number, nonTextHeight: number, lineHeight: number): number {
  return Math.min(3, Math.max(1, Math.round((boxHeight - nonTextHeight) / lineHeight)))
}
