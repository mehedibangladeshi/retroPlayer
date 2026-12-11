import type { TextPage } from '@shared/jFlap'

/** Trust boundary shared by rack parsing and live saves. Empty text is a removal. */
export function textPage(value: unknown): TextPage | null | undefined {
  if (!value || typeof value !== 'object') return undefined
  const p = value as Record<string, unknown>
  if (p.type !== 'text') return undefined
  if (p.title !== undefined && (typeof p.title !== 'string' || p.title.length > 60)) return undefined
  if (p.description !== undefined && (typeof p.description !== 'string' || p.description.length > 1200)) return undefined
  const title = (p.title as string | undefined)?.trim()
  const description = (p.description as string | undefined)?.trim()
  return title || description ? { type: 'text', ...(title && { title }), ...(description && { description }) } : null
}
