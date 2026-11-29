import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Content-addressed JPEGs never change; bound retained data and retry missing files. */
export function imageDataCache(read: (file: string) => Buffer = readFileSync, exists: (file: string) => boolean = existsSync) {
  const cache = new Map<string, string>()
  return (dir: string, name: string | undefined): string | null => {
    if (!name || !/^[a-f0-9]{8,64}\.jpg$/.test(name)) return null
    const path = join(dir, name)
    const hit = cache.get(path)
    if (hit && exists(path)) return hit
    cache.delete(path)
    try {
      const data = 'data:image/jpeg;base64,' + read(path).toString('base64')
      if (cache.size >= 32) cache.delete(cache.keys().next().value!)
      cache.set(path, data)
      return data
    } catch { return null }
  }
}
