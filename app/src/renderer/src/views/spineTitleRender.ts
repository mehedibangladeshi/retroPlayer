import type { TitleNode } from '@shared/titleMarkup'

export type TitleElementSpec = string | {
  type: 'b' | 'i' | 'u' | 'span' | 'br'
  props: { style?: Record<string, string> }
  children: TitleElementSpec[]
}

/** Map parsed title nodes explicitly so node metadata never becomes element props. */
export function titleElementSpec(nodes: TitleNode[]): TitleElementSpec[] {
  return nodes.map((node) => {
    if ('text' in node) return node.text
    if ('br' in node) return { type: 'br', props: {}, children: [] }
    return { type: node.tag, props: { style: node.style }, children: titleElementSpec(node.children) }
  })
}
