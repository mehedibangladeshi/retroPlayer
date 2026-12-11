/**
 * Open while the side windows of a first launch (or a Reset Windows) are still being shown. Until the last one is up,
 * the group's geometry is half-built (a window whose anchor is not shown yet sits at its start spot), so no dock may
 * be read back from it: a stray OS move or resize event of one window would then undock it for good.
 * The deadline keeps a window that never shows from holding the gate forever.
 */
export function launchGate(ids: string[], now: () => number = Date.now, ttlMs = 15000): { shown(id: string): boolean; active(): boolean } {
  const waiting = new Set(ids)
  const deadline = now() + ttlMs
  const active = (): boolean => waiting.size > 0 && now() < deadline
  // Returns true when this call is the one that ended the gate (the caller then lays the group out once).
  return { shown: (id) => (waiting.delete(id) && waiting.size === 0), active }
}
