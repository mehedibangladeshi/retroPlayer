/** Gate for the spine hover sound: true at most once per `minMs`, and never while `busy` (drag or pointer down). */
export function hoverGate(minMs: number): (now: number, busy: boolean) => boolean {
  let last = -Infinity
  return (now, busy) => {
    if (busy || now - last < minMs) return false
    last = now
    return true
  }
}
