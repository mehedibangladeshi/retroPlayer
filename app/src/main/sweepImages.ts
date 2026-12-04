import { readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import type { RackFile } from './rack'

/** Call only after the rack replacement succeeds. Shared sources remain until their last reference goes. */
export function sweepImages(file: RackFile, covers: string, jflap: string): void {
  const coverNames = new Set<string>(), pageNames = new Set<string>()
  for (const entry of file.entries) {
    if (entry.custom?.cover) coverNames.add(entry.custom.cover)
    for (const page of entry.custom?.pages ?? []) if (page.type === 'image') {
      pageNames.add(page.image)
      pageNames.add(page.source)
    }
  }
  for (const [dir, keep] of [[covers, coverNames], [jflap, pageNames]] as const) {
    try {
      for (const name of readdirSync(dir)) if (/^[a-f0-9]{8,64}\.jpg$/.test(name) && !keep.has(name)) {
        try { unlinkSync(join(dir, name)) } catch { /* Cleanup can retry on the next successful rack save. */ }
      }
    } catch { /* The directory may not exist yet. */ }
  }
}
