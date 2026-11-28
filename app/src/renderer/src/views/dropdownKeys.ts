/** Return -1 when there are no options; navigation never wraps. */
export function nextHighlight(index: number, key: string, count: number): number {
  if (count <= 0) return -1
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  const step = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0
  return Math.max(0, Math.min(count - 1, index + step))
}

export function keyAction(key: string, open: boolean): 'open' | 'close' | 'select' | 'move' | 'none' {
  if (!open) return key === 'Enter' || key === ' ' || key === 'ArrowDown' ? 'open' : 'none'
  if (key === 'Escape' || key === 'Tab') return 'close'
  if (key === 'Enter' || key === ' ') return 'select'
  if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') return 'move'
  return 'none'
}
