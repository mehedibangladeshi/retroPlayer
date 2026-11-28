import { sanitizeCss } from '@shared/spineStyle'

type TitleTag = 'b' | 'i' | 'u' | 'span'
export type TitleNode = { text: string } | { tag: TitleTag; style?: Record<string, string>; children: TitleNode[] } | { br: true }

function append(nodes: TitleNode[], text: string): void {
  if (!text) return
  const last = nodes[nodes.length - 1]
  if (last && 'text' in last) last.text += text
  else nodes.push({ text })
}

// Quotes delimit attributes only; entities are deliberately left untouched.
function* tokens(text: string): Generator<string> {
  let start = 0
  while (start < text.length) {
    const open = text.indexOf('<', start)
    if (open < 0) {
      yield text.slice(start)
      return
    }
    if (open > start) yield text.slice(start, open)
    let quote = ''
    let end = open + 1
    for (; end < text.length; end++) {
      const ch = text[end]
      if (quote) {
        if (ch === quote) quote = ''
      } else if (ch === '"' || ch === "'") quote = ch
      else if (ch === '>') break
    }
    yield text.slice(open, end < text.length ? end + 1 : end)
    start = end + 1
  }
}

function inlineStyle(css: string | undefined): Record<string, string> | undefined {
  if (css === undefined) return undefined
  const clean = sanitizeCss(css)
  if (!clean) return undefined
  const style: Record<string, string> = {}
  for (const decl of clean.split('; ')) {
    const colon = decl.indexOf(': ')
    const key = decl.slice(0, colon).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
    style[key] = decl.slice(colon + 2)
  }
  return style
}

type Frame = {
  tag: TitleTag
  raw: string
  parent: TitleNode[]
  children: TitleNode[]
  style?: Record<string, string>
  literal: boolean
}

export function parseTitleMarkup(text: string): TitleNode[] {
  if (typeof text !== 'string') return []
  const result: TitleNode[] = []
  const stack: Frame[] = []
  let nodes = result
  for (const token of tokens(text)) {
    if (/^<br\s*\/?>$/i.test(token)) {
      if (stack.length >= 8) append(nodes, token)
      else nodes.push({ br: true })
      continue
    }
    const close = /^<\/(b|i|u|span)\s*>$/i.exec(token)
    const top = stack[stack.length - 1]
    if (close && top?.tag === close[1].toLowerCase()) {
      stack.pop()
      nodes = top.parent
      if (top.literal) append(nodes, token)
      else {
        const node: TitleNode = { tag: top.tag, children: top.children }
        if (top.style) node.style = top.style
        nodes.push(node)
      }
      continue
    }
    const open = /^<(b|i|u|span)(?:\s+style\s*=\s*(?:"([^"]*)"|'([^']*)'))?\s*>$/i.exec(token)
    if (!open) {
      append(nodes, token)
      continue
    }
    // Overflow frames share the output array, keeping output depth bounded without recursion.
    const literal = stack.length >= 8
    const children: TitleNode[] = literal ? nodes : []
    stack.push({ tag: open[1].toLowerCase() as TitleTag, raw: token, parent: nodes, children,
      style: literal ? undefined : inlineStyle(open[2] ?? open[3]), literal })
    if (literal) append(nodes, token)
    nodes = children
  }
  // An opening tag becomes markup only once its matching close has arrived.
  while (stack.length) {
    const frame = stack.pop()!
    nodes = frame.parent
    if (frame.literal) continue
    append(nodes, frame.raw)
    for (const child of frame.children) {
      if ('text' in child) append(nodes, child.text)
      else nodes.push(child)
    }
  }
  return result
}

export function plainTitle(text: string): string {
  const parts: string[] = []
  function walk(nodes: TitleNode[]): void {
    for (const node of nodes) {
      if ('text' in node) parts.push(node.text)
      else if ('br' in node) parts.push(' ')
      else walk(node.children)
    }
  }
  walk(parseTitleMarkup(text))
  return parts.join('').replace(/\s+/g, ' ').trim()
}
