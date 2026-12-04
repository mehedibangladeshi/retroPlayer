import { renameSync, writeFileSync } from 'node:fs'

/** Main's synchronous writes cannot interleave; rename publishes only the complete image. */
export function atomicFile(path: string, bytes: Uint8Array): void {
  writeFileSync(path + '.tmp', bytes)
  renameSync(path + '.tmp', path)
}
