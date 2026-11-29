/** Serialize writes, coalescing intermediate drag values while preserving the final value. */
export function latestSave<T>(persist: (value: T) => Promise<void>): (value: T) => Promise<void> {
  let pending: { value: T } | undefined
  let running: Promise<void> | undefined
  return value => {
    pending = { value }
    running ??= (async () => {
      try {
        while (pending) {
          const next = pending.value
          pending = undefined
          await persist(next)
        }
      } finally { running = undefined }
    })()
    return running
  }
}
