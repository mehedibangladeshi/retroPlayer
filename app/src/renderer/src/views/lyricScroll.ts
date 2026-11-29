/** A single resize subscription reads the latest engine cue and manual-follow preference. */
export function lyricScroll(centre: (cue: number) => void, observe: (resize: () => void) => () => void) {
  let cue = -1, following = false
  const resize = (): void => { if (following) centre(cue) }
  const dispose = observe(resize)
  return {
    update(current: number, follow: boolean): void { cue = current; following = follow; resize() },
    dispose
  }
}
