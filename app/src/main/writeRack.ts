import { renameSync, writeFileSync } from 'node:fs'
import type { RackFile } from './rack'

/** Throw on failure so editors can retain their draft; publish only after this returns. */
export function writeRack(path: string, file: RackFile): void {
  writeFileSync(path + '.tmp', JSON.stringify(file))
  renameSync(path + '.tmp', path)
}
