/** Only the J-Flap, opened by the user, shows with focus on top; restores (minimize, Linux) stay inactive. */
export function showsWithFocus(hash: string, restoring: boolean): boolean {
  return hash === 'jflap' && !restoring
}

/** A flag that is read and cleared in one step. */
export function oneShot(): { set(): void; take(): boolean } {
  let on = false
  return { set: () => { on = true }, take: () => { const was = on; on = false; return was } }
}
