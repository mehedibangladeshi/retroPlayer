/** Cover edit buttons belong to the cover tab, and are hidden while the J-Flap covers the album. */
export const showCoverButtons = (mode: 'cover' | 'lyric', flapOpen: boolean): boolean => mode === 'cover' && !flapOpen
