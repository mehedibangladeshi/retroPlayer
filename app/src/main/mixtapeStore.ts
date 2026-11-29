import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { MAX_LOAD_PATHS } from '@shared/protocol'
import type { MixtapeRowEdit } from '@shared/api'

export function editPaths(paths: string[], edit: MixtapeRowEdit): string[] {
  const valid = (i: number): boolean => Number.isInteger(i) && i >= 0 && i < paths.length
  if (!edit || !valid(edit.index) || (edit.type !== 'remove' && edit.type !== 'move') || (edit.type === 'move' && !valid(edit.to))) throw Error('Invalid Mixtape row index')
  const next = [...paths]
  const [path] = next.splice(edit.index, 1)
  if (edit.type === 'move') next.splice(edit.to, 0, path)
  return next
}

export interface Mixtape { id: string; name: string; paths: string[]; cover?: string }
const validCover = (cover: unknown): cover is string => typeof cover === 'string' && /^[a-f0-9]{8,64}\.jpg$/.test(cover)
export const isMixtapeId = (id: string): boolean => /^mixtape:[\w-]+$/.test(id)

export function parseMixtapes(raw: unknown): Mixtape[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw.flatMap(value => {
    if (!value || typeof value !== 'object') return []
    const { id, name, paths, cover } = value
    if (typeof id !== 'string' || !isMixtapeId(id) || seen.has(id) || typeof name !== 'string' || !name.trim() || !Array.isArray(paths) || paths.length > MAX_LOAD_PATHS || !paths.every(p => typeof p === 'string' && p && !p.includes('\0'))) return []
    seen.add(id)
    return [{ id, name: name.trim(), paths: [...paths], ...(validCover(cover) ? { cover } : {}) }]
  })
}

/** Publish memory only after atomic replacement succeeds. No audio file is ever written or removed. */
export class MixtapeStore {
  private entries: Mixtape[]
  private file: string
  private io: { write: (path: string, data: string) => void; rename: (from: string, to: string) => void }
  constructor(file: string, io = { write: (path: string, data: string): void => writeFileSync(path, data), rename: renameSync }) {
    this.file = file
    this.io = io
    try { this.entries = parseMixtapes(JSON.parse(readFileSync(file, 'utf8'))) } catch { this.entries = [] }
  }
  list(): Mixtape[] { return this.entries.map(m => ({ ...m, paths: [...m.paths] })) }
  private save(entries: Mixtape[]): void {
    this.io.write(this.file + '.tmp', JSON.stringify(entries))
    this.io.rename(this.file + '.tmp', this.file)
    this.entries = entries
  }
  create(paths: string[], name?: string): Mixtape {
    let n = 1
    while (this.entries.some(m => m.name === `Mixtape ${n}`)) n++
    const m = { id: `mixtape:${randomUUID()}`, name: name?.trim() || `Mixtape ${n}`, paths: [...paths] }
    if (parseMixtapes([m]).length !== 1) throw Error('Invalid Mixtape tracks')
    this.save([...this.entries, m])
    return { ...m, paths: [...m.paths] }
  }
  addTrack(path: string, id: string | null): Mixtape {
    if (typeof path !== 'string' || !path || path.includes('\0')) throw Error('Invalid Mixtape track')
    if (id === null) return this.create([path])
    const target = this.entries.find(m => m.id === id)
    if (!target) throw Error('Mixtape not found')
    if (target.paths.length >= MAX_LOAD_PATHS) throw Error('This Mixtape is full')
    const updated = { ...target, paths: [...target.paths, path] }
    this.save(this.entries.map(m => m.id === id ? updated : m))
    return { ...updated, paths: [...updated.paths] }
  }
  editRows(id: string, edit: MixtapeRowEdit): Mixtape {
    const target = this.entries.find(m => m.id === id)
    if (!target) throw Error('Mixtape not found')
    const updated = { ...target, paths: editPaths(target.paths, edit) }
    this.save(this.entries.map(m => m.id === id ? updated : m))
    return { ...updated, paths: [...updated.paths] }
  }
  rename(id: string, name: string): void {
    this.editMetadata(id, { name })
  }
  editMetadata(id: string, patch: { name?: string; cover?: string | null }): void {
    const target = this.entries.find(m => m.id === id)
    if (!target) throw Error('Mixtape not found')
    if (patch.name !== undefined && (typeof patch.name !== 'string' || !patch.name.trim())) throw Error('A Mixtape needs a name')
    if (patch.cover !== undefined && patch.cover !== null && !validCover(patch.cover)) throw Error('Invalid Mixtape cover')
    const updated = { ...target, ...(patch.name !== undefined ? { name: patch.name.trim() } : {}) }
    if (patch.cover === null) delete updated.cover
    else if (patch.cover !== undefined) updated.cover = patch.cover
    this.save(this.entries.map(m => m.id === id ? updated : m))
  }
  delete(id: string): void { this.save(this.entries.filter(m => m.id !== id)) }
  clear(): void { this.save([]) }
}
